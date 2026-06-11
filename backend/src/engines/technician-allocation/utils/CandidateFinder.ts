import { DrizzleClient, db } from '../../../db';
import { service, booking, technician, technicianService, technicianAvailability, bookingOffer } from '../../../db/schema';
import { eq, and, or, inArray, isNull, notInArray } from 'drizzle-orm';
import { calculateDistance } from '../../../utils/geolocation';
import { config } from '../../../config';
import { getDayOfWeek, isTimeInRange, getWeekStartDate } from '../../../utils/helpers';
import { ConflictValidator } from '../validators/ConflictValidator';
import { CapacityValidator } from '../validators/CapacityValidator';
import { LeaveUtils } from '../../../utils/leaveUtils';
import { TravelAvailabilityEngine } from '../schedulers/TravelAvailabilityEngine';

export interface TechnicianMatchCandidate {
    technicianId: string;
    distance: number;
    isAvailable: boolean;
    rating: number;
    withinRadius: boolean;
    activeBookingsCount: number;
    completionRate: number;
    /** Dynamic travel time in minutes computed by TravelAvailabilityEngine. */
    dynamicTravelMinutes: number;
    /** Estimated driving distance in km. null if fallback was used (no coordinates). */
    dynamicDistanceKm: number | null;
    technician: any;
}

export class CandidateFinder {
    /**
     * Finds all qualified, available technicians for a service booking and returns them with computed attributes.
     */
    static async findCandidates(
        _tenantId: string,
        serviceId: string,
        latitude: number | null,
        longitude: number | null,
        scheduledDate: Date,
        scheduledTime: string,
        excludeBookingId?: string,
        excludeTechnicianId?: string,
        tx?: DrizzleClient,
        durationOverride?: number,
        attemptedTechnicianIds?: string[]
    ): Promise<TechnicianMatchCandidate[]> {
        const client = tx || db;
        const dayOfWeek = getDayOfWeek(scheduledDate);
        const targetWeekStart = getWeekStartDate(scheduledDate);

        const excludeIds = new Set<string>();
        if (excludeTechnicianId) excludeIds.add(excludeTechnicianId);
        if (attemptedTechnicianIds) attemptedTechnicianIds.forEach(id => excludeIds.add(id));

        if (excludeBookingId) {
            const existingOffers = await client.query.bookingOffer.findMany({
                where: eq(bookingOffer.bookingId, excludeBookingId),
                columns: { technicianId: true }
            });
            for (const offer of existingOffers) {
                excludeIds.add(offer.technicianId);
            }
        }

        // Fetch service to get buffers for conflict checking inside
        const serviceRecord = await client.query.service.findFirst({
            where: eq(service.id, serviceId),
            columns: { baseDuration: true, bufferTime: true, travelBuffer: true }
        });

        let duration = durationOverride || serviceRecord?.baseDuration || 60;
        if (excludeBookingId) {
            const bookingRecord = await client.query.booking.findFirst({
                where: eq(booking.id, excludeBookingId),
                columns: { totalDuration: true, baseDuration: true }
            });
            if (bookingRecord) {
                duration = bookingRecord.totalDuration || bookingRecord.baseDuration || 60;
            }
        }
        const safetyBuffer = serviceRecord?.bufferTime || 0;
        // travelBuffer on the service is kept as the static fallback seed for CapacityValidator.
        // Actual per-candidate travel time is computed dynamically by TravelAvailabilityEngine below.
        const travelBuffer = serviceRecord?.travelBuffer !== undefined ? serviceRecord.travelBuffer : 30;

        // Find technicians who match basic criteria
        const techniciansList = await client.query.technician.findMany({
            where: and(
                eq(technician.status, 'ACTIVE'),
                eq(technician.isAvailable, true),
                eq(technician.isVerified, true),
                excludeIds.size > 0 ? notInArray(technician.id, Array.from(excludeIds)) : undefined
            ),
            with: {
                technicianServices: {
                    where: and(
                        eq(technicianService.serviceId, serviceId),
                        eq(technicianService.isActive, true)
                    ),
                },
                technicianAvailabilities: {
                    where: and(
                        eq(technicianAvailability.dayOfWeek, dayOfWeek),
                        or(
                            eq(technicianAvailability.weekStartDate, targetWeekStart.toISOString()),
                            isNull(technicianAvailability.weekStartDate)
                        )
                    ),
                },
                bookings: {
                    where: inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS']),
                }
            },
        });

        // Filter technicians who provide this service (simulating `some` filter on relation)
        const activeTechnicians = techniciansList.filter((t: any) => t.technicianServices.length > 0);

        const candidates: TechnicianMatchCandidate[] = [];

        for (const tech of activeTechnicians) {
            // 0. Date-Specific Leave Check (Highest Priority)
            const isBlockedByLeave = await LeaveUtils.isTechnicianOnLeaveOnDate(
                tech.id,
                scheduledDate,
                scheduledTime,
                duration,
                safetyBuffer
            );

            if (isBlockedByLeave) {
                continue; // completely reject technician!
            }

            // 1. Shift timing check: Priority override check
            let isAvailableAtTime = false;
            
            // Find explicit override matching the exact weekStartDate Monday UTC Midnight timestamp
            const overrideAvail = tech.technicianAvailabilities.find(
                (avail: any) => avail.weekStartDate && new Date(avail.weekStartDate).getTime() === targetWeekStart.getTime()
            );
            
            // Find default recurring availability
            const defaultAvail = tech.technicianAvailabilities.find(
                (avail: any) => avail.weekStartDate === null
            );

            // Prioritize override. If override exists, it dictates availability (even if isActive: false).
            // If override is absent, fallback to default.
            const resolvedAvail = overrideAvail || defaultAvail;

            if (!resolvedAvail) {
                // If technician has never configured any availability at all, default to 09:00 - 18:00
                isAvailableAtTime = isTimeInRange(scheduledTime, '09:00', '18:00');
            } else {
                // Check if the resolved shift is active and within range
                isAvailableAtTime = resolvedAvail.isActive && isTimeInRange(scheduledTime, resolvedAvail.startTime, resolvedAvail.endTime);
            }

            if (!isAvailableAtTime) {
                continue;
            }

            // 2. Schedule conflicts check
            const conflictCheck = await ConflictValidator.checkConflict(
                tech.id,
                scheduledDate,
                scheduledTime,
                serviceId,
                excludeBookingId,
                client
            );

            if (conflictCheck.hasConflict) {
                continue;
            }

            // 3. Daily Capacity limit check
            const capacityCheck = await CapacityValidator.validateCapacity(
                tech.id,
                scheduledDate,
                duration,
                safetyBuffer,
                travelBuffer,
                excludeBookingId,
                client
            );

            if (!capacityCheck.valid) {
                continue;
            }

            // 4. Geolocation distance calculations (straight-line from home, for radius check)
            let distance = 999999;
            let withinRadius = false;

            if (
                latitude !== null &&
                longitude !== null &&
                tech.latitude !== null &&
                tech.longitude !== null
            ) {
                distance = calculateDistance(
                    latitude,
                    longitude,
                    tech.latitude,
                    tech.longitude
                );

                if (distance <= Math.min(tech.serviceRadius, config.maxTechnicianDistanceKm)) {
                    withinRadius = true;
                }
            }

            // 5. Dynamic travel time & distance (TravelAvailabilityEngine)
            const travelResult = await TravelAvailabilityEngine.calculate(
                _tenantId,
                {
                    id: tech.id,
                    latitude: tech.latitude ?? null,
                    longitude: tech.longitude ?? null,
                    lastLatitude: (tech as any).lastLatitude ?? null,
                    lastLongitude: (tech as any).lastLongitude ?? null,
                    lastLocationAt: (tech as any).lastLocationAt ?? null,
                },
                latitude,
                longitude,
                scheduledDate,
                scheduledTime
            );

            // 6. Reject candidates who exceed their personal travel limits (before scoring)
            if (
                travelResult.distanceKm !== null &&
                travelResult.distanceKm > ((tech as any).maxTravelDistanceKm ?? 20)
            ) {
                continue;
            }
            if (travelResult.travelMinutes > ((tech as any).maxTravelMinutes ?? 45)) {
                continue;
            }

            const completionRate = (tech as any).completionRate !== undefined ? (tech as any).completionRate : 100;

            candidates.push({
                technicianId: tech.id,
                distance,
                isAvailable: true,
                rating: tech.averageRating,
                withinRadius,
                activeBookingsCount: tech.bookings.length,
                completionRate,
                dynamicTravelMinutes: travelResult.travelMinutes,
                dynamicDistanceKm: travelResult.distanceKm,
                technician: tech,
            });
        }

        return candidates;
    }
}

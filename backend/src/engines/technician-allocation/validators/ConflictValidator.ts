import { DrizzleClient, db } from '../../../db';
import { service, booking, technician } from '../../../db/schema';
import { eq, and, ne, inArray } from 'drizzle-orm';
import { ReservationCalculator } from '../schedulers/ReservationCalculator';
import { formatDateYYYYMMDD } from '../../../utils/helpers';
import { TravelAvailabilityEngine } from '../schedulers/TravelAvailabilityEngine';

export class ConflictValidator {
    /**
     * Checks if a technician has conflicting bookings or unresolved past bookings.
     * Uses TravelAvailabilityEngine to compute dynamic travel buffers between
     * the target booking coordinates and each existing booking when checking overlaps.
     * Optionally takes a Drizzle transaction client.
     */
    static async checkConflict(
        technicianId: string,
        scheduledDate: Date,
        scheduledTime: string,
        serviceId: string,
        excludeBookingId?: string,
        tx?: DrizzleClient,
        tenantId?: string,
        destLatitude?: number | null,
        destLongitude?: number | null
    ): Promise<{ hasConflict: boolean; error?: string }> {
        const client = tx || db;

        // Fetch service details for durations and buffers
        const serviceRecord = await client.query.service.findFirst({
            where: eq(service.id, serviceId),
            columns: { baseDuration: true, bufferTime: true, travelBuffer: true }
        });

        let duration = serviceRecord?.baseDuration || 60;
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
        const travelBuffer = serviceRecord?.travelBuffer !== undefined ? serviceRecord.travelBuffer : 30;

        const { scheduledStart, reservedUntil } = ReservationCalculator.calculate(
            scheduledDate,
            scheduledTime,
            duration,
            safetyBuffer,
            travelBuffer
        );

        // Get today's local date string (YYYY-MM-DD) to check for truly unresolved bookings from past days
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;

        // Query active bookings for the technician to check for schedule overlaps or past unresolved bookings
        const existingBookings = await client.query.booking.findMany({
            where: and(
                eq(booking.technicianId, technicianId),
                inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS']),
                excludeBookingId ? ne(booking.id, excludeBookingId) : undefined
            ),
            with: {
                service: true
            }
        });

        // Load technician record once for TravelAvailabilityEngine origin resolution
        const techRecord = tenantId ? await client.query.technician.findFirst({
            where: eq(technician.id, technicianId),
            columns: {
                id: true,
                latitude: true,
                longitude: true,
                lastLatitude: true,
                lastLongitude: true,
                lastLocationAt: true,
            }
        }) : null;

        for (const B_exist of existingBookings) {
            const dateExistStr = formatDateYYYYMMDD(B_exist.scheduledDate);
            const startExist = new Date(`${dateExistStr}T${B_exist.scheduledTime}:00+05:30`);
            
            let endExist: Date;
            if (B_exist.reservedUntil) {
                endExist = new Date(B_exist.reservedUntil);
            } else {
                const existDur = B_exist.baseDuration || 60;
                const existSaf = B_exist.safetyBuffer !== null ? B_exist.safetyBuffer : (B_exist.service?.bufferTime || 0);

                // Use dynamic travel time if we have tenant context and destination coordinates;
                // otherwise fall back to the stored static travelBuffer.
                let existTrav: number;
                if (tenantId && techRecord && destLatitude != null && destLongitude != null) {
                    const travelResult = await TravelAvailabilityEngine.calculate(
                        tenantId,
                        {
                            id: techRecord.id,
                            latitude: techRecord.latitude ?? null,
                            longitude: techRecord.longitude ?? null,
                            lastLatitude: (techRecord as any).lastLatitude ?? null,
                            lastLongitude: (techRecord as any).lastLongitude ?? null,
                            lastLocationAt: (techRecord as any).lastLocationAt ?? null,
                        },
                        destLatitude,
                        destLongitude,
                        new Date(B_exist.scheduledDate),
                        B_exist.scheduledTime
                    );
                    existTrav = travelResult.travelMinutes;
                } else {
                    existTrav = B_exist.travelBuffer !== null ? B_exist.travelBuffer : (B_exist.service?.travelBuffer || 30);
                }

                endExist = new Date(startExist.getTime() + (existDur + existSaf + existTrav) * 60 * 1000);
            }

            // Past Day active unresolved bookings (work scheduled before today that is not completed/cancelled)
            if (dateExistStr < todayStr && ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'].includes(B_exist.status)) {
                return {
                    hasConflict: true,
                    error: `Technician has an unresolved booking (${B_exist.status}) from a past day (${dateExistStr}) that must be completed first.`
                };
            }

            // Time Overlap Check
            if (scheduledStart < endExist && reservedUntil > startExist) {
                const formattedEnd = endExist.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
                return {
                    hasConflict: true,
                    error: `Scheduling conflict: Technician has a booking at ${B_exist.scheduledTime} on ${dateExistStr} (reserved until ${formattedEnd}).\nTry another Date and Time\nIf not possible contact customer service.`
                };
            }
        }

        return { hasConflict: false };
    }
}

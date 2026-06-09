import { db } from '../db';
import { booking } from '../db/schema';
import { eq } from 'drizzle-orm';
import { CandidateFinder } from '../engines/technician-allocation/utils/CandidateFinder';
import { BookingAssigner } from '../engines/technician-allocation/utils/BookingAssigner';
import { ConflictValidator } from '../engines/technician-allocation/validators/ConflictValidator';
import { ScheduleRevalidator } from '../engines/technician-allocation/schedulers/ScheduleRevalidator';
import { TechnicianAllocationEngine } from '../engines/technician-allocation/TechnicianAllocationEngine';

export interface TechnicianMatch {
    technicianId: string;
    distance: number;
    isAvailable: boolean;
    rating: number;
    withinRadius: boolean;
}

export class TechnicianMatchingService {
    /**
     * Find available technicians for a service.
     * Backwards-compatible wrapper delegating to CandidateFinder.
     */
    async findAvailableTechnicians(
        tenantId: string,
        serviceId: string,
        latitude: number | null,
        longitude: number | null,
        scheduledDate: Date,
        scheduledTime: string,
        durationOverride?: number
    ): Promise<TechnicianMatch[]> {
        const candidates = await CandidateFinder.findCandidates(
            tenantId,
            serviceId,
            latitude,
            longitude,
            scheduledDate,
            scheduledTime,
            undefined,
            undefined,
            undefined,
            durationOverride
        );

        // Sort using the same logic as the original findAvailableTechnicians
        candidates.sort((a, b) => {
            if (a.withinRadius !== b.withinRadius) {
                return a.withinRadius ? -1 : 1;
            }
            if (b.rating !== a.rating) {
                return b.rating - a.rating;
            }
            return a.distance - b.distance;
        });

        return candidates.map((c) => ({
            technicianId: c.technicianId,
            distance: c.distance,
            isAvailable: c.isAvailable,
            rating: c.rating,
            withinRadius: c.withinRadius,
        }));
    }

    /**
     * Assign best technician to booking.
     * Backwards-compatible wrapper delegating to TechnicianAllocationEngine.
     */
    async assignTechnician(bookingId: string): Promise<string | null> {
        const res = await TechnicianAllocationEngine.allocate({
            bookingId,
            strategyType: 'AUTO_ASSIGN',
        });
        return res.success ? res.technicianId : null;
    }

    /**
     * Reassign booking to another technician.
     * Backwards-compatible wrapper using CandidateFinder and BookingAssigner.
     */
    async reassignTechnician(bookingId: string, excludeTechnicianId?: string): Promise<string | null> {
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
        });

        if (!bookingRecord) {
            throw new Error('Booking not found');
        }

        const candidates = await CandidateFinder.findCandidates(
            '',
            bookingRecord.serviceId,
            bookingRecord.serviceLatitude,
            bookingRecord.serviceLongitude,
            bookingRecord.scheduledDate ? new Date(bookingRecord.scheduledDate) : new Date(), // scheduledDate is mode 'string'
            bookingRecord.scheduledTime,
            bookingRecord.id,
            excludeTechnicianId
        );

        if (candidates.length === 0) {
            return null;
        }

        // Sort candidates
        candidates.sort((a, b) => {
            if (a.withinRadius !== b.withinRadius) {
                return a.withinRadius ? -1 : 1;
            }
            if (b.rating !== a.rating) {
                return b.rating - a.rating;
            }
            return a.distance - b.distance;
        });

        const newTechnician = candidates[0];

        const assignResult = await BookingAssigner.assign(
            bookingRecord.id,
            newTechnician.technicianId,
            'Booking reassigned to new technician',
            {
                previousTechnicianId: excludeTechnicianId,
                newTechnicianId: newTechnician.technicianId,
            }
        );

        return assignResult.success ? newTechnician.technicianId : null;
    }

    /**
     * Check if a technician has conflicting bookings or unresolved past bookings.
     * Backwards-compatible wrapper delegating to ConflictValidator.
     */
    async checkTechnicianConflict(
        technicianId: string,
        scheduledDate: Date,
        scheduledTime: string,
        serviceId: string,
        excludeBookingId?: string,
        tx?: any
    ): Promise<{ hasConflict: boolean; error?: string }> {
        return ConflictValidator.checkConflict(
            technicianId,
            scheduledDate,
            scheduledTime,
            serviceId,
            excludeBookingId,
            tx
        );
    }

    /**
     * Revalidate a technician's schedule:
     * Backwards-compatible wrapper delegating to ScheduleRevalidator.
     */
    async revalidateTechnicianSchedule(technicianId: string): Promise<void> {
        return ScheduleRevalidator.revalidateSchedule(technicianId);
    }
}

export default new TechnicianMatchingService();

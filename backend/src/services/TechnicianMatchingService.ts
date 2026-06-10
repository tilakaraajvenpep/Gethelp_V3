import { DrizzleClient } from '../db';
import { CandidateFinder } from '../engines/technician-allocation/utils/CandidateFinder';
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
    async reassignTechnician(
        bookingId: string,
        excludeTechnicianId?: string,
        attemptedTechnicianIds?: string[],
        tx?: DrizzleClient
    ): Promise<string | null> {
        const res = await TechnicianAllocationEngine.allocate({
            bookingId,
            strategyType: 'AUTO_ASSIGN',
            excludeTechnicianId,
            attemptedTechnicianIds,
        }, tx);
        return res.success ? res.technicianId : null;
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

import { DrizzleTx, db } from '../../../db';
import { booking } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { IAllocationStrategy } from '../interfaces/IAllocationStrategy';
import { AllocationRequest } from '../types/AllocationRequest';
import { AllocationResponse } from '../types/AllocationResponse';
import { CandidateFinder } from '../utils/CandidateFinder';
import { BookingAssigner } from '../utils/BookingAssigner';

export class HighestRatedStrategy implements IAllocationStrategy {
    async allocate(
        request: AllocationRequest,
        tx?: DrizzleTx
    ): Promise<AllocationResponse> {
        const client = tx || db;

        // 1. Fetch booking
        const bookingRecord = await client.query.booking.findFirst({
            where: eq(booking.id, request.bookingId),
        });

        if (!bookingRecord) {
            return { success: false, technicianId: null, message: 'Booking not found' };
        }

        // 2. Fetch candidates
        const candidates = await CandidateFinder.findCandidates(
            '',
            bookingRecord.serviceId,
            request.latitude !== undefined ? request.latitude : bookingRecord.serviceLatitude,
            request.longitude !== undefined ? request.longitude : bookingRecord.serviceLongitude,
            new Date(bookingRecord.scheduledDate),
            bookingRecord.scheduledTime,
            bookingRecord.id,
            request.excludeTechnicianId,
            client,
            undefined,
            request.attemptedTechnicianIds
        );

        if (candidates.length === 0) {
            return {
                success: false,
                technicianId: null,
                message: 'No available technicians found'
            };
        }

        // 3. Sort by rating (descending), activeBookingsCount (ascending), distance (ascending)
        candidates.sort((a, b) => {
            if (b.rating !== a.rating) {
                return b.rating - a.rating;
            }
            if (a.activeBookingsCount !== b.activeBookingsCount) {
                return a.activeBookingsCount - b.activeBookingsCount;
            }
            return a.distance - b.distance;
        });

        const bestMatch = candidates[0];

        // 4. Assign
        const assignResult = await BookingAssigner.assign(
            bookingRecord.id,
            bestMatch.technicianId,
            `Technician assigned via HIGHEST_RATED strategy (rating: ${bestMatch.rating.toFixed(1)})`,
            {
                rating: bestMatch.rating,
                strategy: 'HIGHEST_RATED',
            },
            tx
        );

        return {
            success: assignResult.success,
            technicianId: assignResult.success ? bestMatch.technicianId : null,
            message: assignResult.message,
            data: { candidate: bestMatch }
        };
    }
}

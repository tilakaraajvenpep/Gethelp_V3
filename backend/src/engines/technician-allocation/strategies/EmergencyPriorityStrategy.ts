import { DrizzleTx, db } from '../../../db';
import { booking } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { IAllocationStrategy } from '../interfaces/IAllocationStrategy';
import { AllocationRequest } from '../types/AllocationRequest';
import { AllocationResponse } from '../types/AllocationResponse';
import { CandidateFinder } from '../utils/CandidateFinder';
import { BookingAssigner } from '../utils/BookingAssigner';

export class EmergencyPriorityStrategy implements IAllocationStrategy {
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

        // 3. Emergency sorting: Absolute distance (ascending) first to prioritize the fastest physically located technician, then rating desc
        candidates.sort((a, b) => {
            if (a.distance !== b.distance) {
                return a.distance - b.distance;
            }
            return b.rating - a.rating;
        });

        const closestTechnician = candidates[0];

        // 4. Assign
        const assignResult = await BookingAssigner.assign(
            bookingRecord.id,
            closestTechnician.technicianId,
            `Technician dispatched instantly via EMERGENCY strategy (distance: ${
                closestTechnician.distance !== 999999 ? closestTechnician.distance.toFixed(2) + 'km' : 'N/A'
            })`,
            {
                distance: closestTechnician.distance !== 999999 ? closestTechnician.distance : null,
                strategy: 'EMERGENCY',
            },
            tx
        );

        return {
            success: assignResult.success,
            technicianId: assignResult.success ? closestTechnician.technicianId : null,
            message: assignResult.message,
            data: { candidate: closestTechnician }
        };
    }
}

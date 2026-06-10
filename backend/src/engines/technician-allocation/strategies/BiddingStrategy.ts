import { DrizzleTx, db } from '../../../db';
import { booking, service, bookingBid } from '../../../db/schema';
import { eq, asc } from 'drizzle-orm';
import { IAllocationStrategy } from '../interfaces/IAllocationStrategy';
import { AllocationRequest } from '../types/AllocationRequest';
import { AllocationResponse } from '../types/AllocationResponse';
import { BookingAssigner } from '../utils/BookingAssigner';
import { ConflictValidator } from '../validators/ConflictValidator';
import { CapacityValidator } from '../validators/CapacityValidator';

export class BiddingStrategy implements IAllocationStrategy {
    async allocate(
        request: AllocationRequest,
        tx?: DrizzleTx
    ): Promise<AllocationResponse> {
        const client = tx || db;

        // 1. Fetch booking
        const bookingRecord = await client.query.booking.findFirst({
            where: eq(booking.id, request.bookingId),
            with: {
                bookingBids: {
                    orderBy: [asc(bookingBid.amount)]
                }
            }
        });

        if (!bookingRecord) {
            return { success: false, technicianId: null, message: 'Booking not found' };
        }

        let targetTechnicianId: string | null = request.technicianId || null;
        let winningBidAmount: number | null = request.bidAmount || null;

        if (targetTechnicianId) {
            // Manual/specific technician assignment
            if (!winningBidAmount) {
                const specificBid = bookingRecord.bookingBids.find((b: any) => b.technicianId === targetTechnicianId);
                winningBidAmount = specificBid ? specificBid.amount : null;
            }
        } else {
            // Auto-assignment: Pick lowest valid bidder
            if (!bookingRecord.bookingBids || bookingRecord.bookingBids.length === 0) {
                return {
                    success: false,
                    technicianId: null,
                    message: 'No bids placed for this booking'
                };
            }

            // Loop through bids to find first valid candidate
            for (const bid of bookingRecord.bookingBids) {
                const serviceRecord = await client.query.service.findFirst({
                    where: eq(service.id, bookingRecord.serviceId),
                    columns: { baseDuration: true, bufferTime: true, travelBuffer: true }
                });

                const duration = bookingRecord.totalDuration || bookingRecord.baseDuration || serviceRecord?.baseDuration || 60;
                const safety = serviceRecord?.bufferTime || 0;
                const travel = serviceRecord?.travelBuffer || 30;

                const conflictCheck = await ConflictValidator.checkConflict(
                    bid.technicianId,
                    new Date(bookingRecord.scheduledDate),
                    bookingRecord.scheduledTime,
                    bookingRecord.serviceId,
                    bookingRecord.id,
                    client
                );

                const capacityCheck = await CapacityValidator.validateCapacity(
                    bid.technicianId,
                    new Date(bookingRecord.scheduledDate),
                    duration,
                    safety,
                    travel,
                    bookingRecord.id,
                    client
                );

                if (!conflictCheck.hasConflict && capacityCheck.valid) {
                    targetTechnicianId = bid.technicianId;
                    winningBidAmount = bid.amount;
                    break;
                }
            }

            if (!targetTechnicianId) {
                return {
                    success: false,
                    technicianId: null,
                    message: 'All bidders have scheduling conflicts or capacity limits exceeded'
                };
            }
        }

        // 3. Assign winning bidder using BookingAssigner
        const amountMsg = winningBidAmount !== null ? `amount ₹${winningBidAmount}` : 'winning bid';
        const assignResult = await BookingAssigner.assign(
            bookingRecord.id,
            targetTechnicianId,
            `Assigned to winning bidder with ${amountMsg}`,
            {
                bidAmount: winningBidAmount,
                strategy: 'BIDDING',
            },
            tx,
            winningBidAmount !== null 
                ? { basePrice: winningBidAmount, totalAmount: winningBidAmount, subtotal: winningBidAmount } 
                : undefined
        );

        return {
            success: assignResult.success,
            technicianId: assignResult.success ? targetTechnicianId : null,
            message: assignResult.message,
            data: { bidAmount: winningBidAmount }
        };
    }
}

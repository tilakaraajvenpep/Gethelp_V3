import crypto from 'crypto';
import { DrizzleClient, db } from '../../../db';
import { booking, scheduleConflict, bookingEvent, bookingBid } from '../../../db/schema';
import { eq, and, inArray, asc } from 'drizzle-orm';
import logger from '../../../config/logger';

export class ScheduleRevalidator {
    /**
     * Revalidates a technician's schedule:
     * 1. Detects overlaps in confirmed/assigned bookings and flags conflicts.
     * 2. Prunes conflicting/overlapping bids placed by this technician.
     */
    static async revalidateSchedule(
        technicianId: string,
        tx?: DrizzleClient
    ): Promise<void> {
        const client = tx || db;

        // 1. Fetch active bookings sorted chronologically
        const bookings = await client.query.booking.findMany({
            where: and(
                eq(booking.technicianId, technicianId),
                inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'])
            ),
            orderBy: [asc(booking.scheduledDate)],
            with: {
                service: true
            }
        });

        for (let i = 0; i < bookings.length; i++) {
            const b1 = bookings[i];
            const dateStr1 = new Date(b1.scheduledDate).toISOString().split('T')[0];
            const start1 = new Date(`${dateStr1}T${b1.scheduledTime}:00+05:30`);
            
            const dur1 = b1.baseDuration || 60;
            const saf1 = b1.safetyBuffer !== null ? b1.safetyBuffer : (b1.service?.bufferTime || 0);
            const trav1 = b1.travelBuffer !== null ? b1.travelBuffer : (b1.service?.travelBuffer || 30);
            const end1 = b1.reservedUntil ? new Date(b1.reservedUntil) : new Date(start1.getTime() + (dur1 + saf1 + trav1) * 60 * 1000);

            for (let j = i + 1; j < bookings.length; j++) {
                const b2 = bookings[j];
                const dateStr2 = new Date(b2.scheduledDate).toISOString().split('T')[0];
                const start2 = new Date(`${dateStr2}T${b2.scheduledTime}:00+05:30`);
                
                const dur2 = b2.baseDuration || 60;
                const saf2 = b2.safetyBuffer !== null ? b2.safetyBuffer : (b2.service?.bufferTime || 0);
                const trav2 = b2.travelBuffer !== null ? b2.travelBuffer : (b2.service?.travelBuffer || 30);
                const end2 = b2.reservedUntil ? new Date(b2.reservedUntil) : new Date(start2.getTime() + (dur2 + saf2 + trav2) * 60 * 1000);

                // Overlap check
                if (start1 < end2 && end1 > start2) {
                    logger.warn(`Overlap detected between booking ${b1.bookingNumber} and ${b2.bookingNumber} for technician ${technicianId}. Creating Conflict Record and Schedule Alert.`);
                    
                    // 1. Create dedicated ScheduleConflict record
                    await client.insert(scheduleConflict).values({
                        id: crypto.randomUUID(),
                        technicianId,
                        bookingIdA: b1.id,
                        bookingIdB: b2.id,
                        conflictReason: `Booking ${b2.bookingNumber} (${b2.scheduledTime}) overlaps with booking ${b1.bookingNumber} (${b1.scheduledTime} - reserved until ${end1.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}).`,
                        status: 'OPEN'
                    });

                    // 2. Mark booking as requiring manual reassignment
                    await client.update(booking)
                        .set({
                            subStatus: 'REQUIRES_REASSIGNMENT',
                            updatedAt: new Date().toISOString()
                        })
                        .where(eq(booking.id, b2.id));

                    // 3. Create alert event
                    await client.insert(bookingEvent).values({
                        id: crypto.randomUUID(),
                        bookingId: b2.id,
                        eventType: 'DISPUTED',
                        description: `SCHEDULE CONFLICT DETECTED: This booking overlaps with technician's other active booking ${b1.bookingNumber} (${b1.scheduledTime} - reserved until ${end1.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}). Requires Admin Review.`,
                        metadata: {
                            conflictingBookingId: b1.id,
                            conflictingBookingNumber: b1.bookingNumber,
                            technicianId
                        }
                    });
                }
            }
        }

        // 2. Fetch all bids placed by the technician
        const bids = await client.query.bookingBid.findMany({
            where: eq(bookingBid.technicianId, technicianId),
            with: {
                booking: {
                    with: {
                        service: true
                    }
                }
            }
        });

        // Fetch active bookings
        const activeBookings = await client.query.booking.findMany({
            where: and(
                eq(booking.technicianId, technicianId),
                inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'])
            ),
            with: {
                service: true
            }
        });

        for (const bid of bids) {
            if (bid.booking.status !== 'PENDING') {
                continue;
            }

            const bidDateStr = new Date(bid.booking.scheduledDate).toISOString().split('T')[0];
            const bidStart = new Date(`${bidDateStr}T${bid.booking.scheduledTime}:00+05:30`);
            const bidDur = bid.booking.baseDuration || 60;
            const bidSaf = bid.booking.safetyBuffer !== null ? bid.booking.safetyBuffer : (bid.booking.service?.bufferTime || 0);
            const bidTrav = bid.booking.travelBuffer !== null ? bid.booking.travelBuffer : (bid.booking.service?.travelBuffer || 30);
            const bidEnd = bid.booking.reservedUntil ? new Date(bid.booking.reservedUntil) : new Date(bidStart.getTime() + (bidDur + bidSaf + bidTrav) * 60 * 1000);

            let bidConflicts = false;

            for (const activeB of activeBookings) {
                const activeDateStr = new Date(activeB.scheduledDate).toISOString().split('T')[0];
                const activeStart = new Date(`${activeDateStr}T${activeB.scheduledTime}:00+05:30`);
                const activeDur = activeB.baseDuration || 60;
                const activeSaf = activeB.safetyBuffer !== null ? activeB.safetyBuffer : (activeB.service?.bufferTime || 0);
                const activeTrav = activeB.travelBuffer !== null ? activeB.travelBuffer : (activeB.service?.travelBuffer || 30);
                const activeEnd = activeB.reservedUntil ? new Date(activeB.reservedUntil) : new Date(activeStart.getTime() + (activeDur + activeSaf + activeTrav) * 60 * 1000);

                if (bidStart < activeEnd && bidEnd > activeStart) {
                    bidConflicts = true;
                    break;
                }
            }

            if (bidConflicts) {
                logger.info(`Deleting conflicting bid ${bid.id} for booking ${bid.bookingId} as it overlaps with technician schedule.`);
                
                await client.delete(bookingBid).where(eq(bookingBid.id, bid.id));

                await client.insert(bookingEvent).values({
                    id: crypto.randomUUID(),
                    bookingId: bid.bookingId,
                    eventType: 'REJECTED',
                    description: `Technician bid removed automatically due to conflict with their active assignments.`
                });
            }
        }
    }
}

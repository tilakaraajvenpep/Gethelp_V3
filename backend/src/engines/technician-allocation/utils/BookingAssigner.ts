import crypto from 'crypto';
import { DrizzleClient, db } from '../../../db';
import { booking, service, bookingEvent } from '../../../db/schema';
import { eq, sql } from 'drizzle-orm';
import logger from '../../../config/logger';
import { ReservationCalculator } from '../schedulers/ReservationCalculator';
import { ConflictValidator } from '../validators/ConflictValidator';
import { ScheduleRevalidator } from '../schedulers/ScheduleRevalidator';
import TechnicianAvailabilityService from '../../../services/TechnicianAvailabilityService';

export class BookingAssigner {
    /**
     * Executes the transactional assignment of a booking to a technician.
     * Handles row locking, atomic re-validation, database updates, event logging, and schedule revalidation.
     */
    static async assign(
        bookingId: string,
        technicianId: string,
        description: string,
        metadata?: any,
        tx?: DrizzleClient,
        additionalUpdateData?: any
    ): Promise<{ success: boolean; message: string }> {
        const client = tx || db;

        // Fetch booking
        const bookingRecord = await client.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: { service: true }
        });

        if (!bookingRecord) {
            return { success: false, message: 'Booking not found' };
        }

        // Fetch service details for durations and buffers
        const serviceRecord = await client.query.service.findFirst({
            where: eq(service.id, bookingRecord.serviceId),
            columns: { baseDuration: true, bufferTime: true, travelBuffer: true }
        });

        const duration = bookingRecord.totalDuration || bookingRecord.baseDuration || serviceRecord?.baseDuration || 60;
        const safetyBuffer = serviceRecord?.bufferTime || 0;
        const travelBuffer = serviceRecord?.travelBuffer || 30;

        const { reservedUntil } = ReservationCalculator.calculate(
            bookingRecord.scheduledDate,
            bookingRecord.scheduledTime,
            duration,
            safetyBuffer,
            travelBuffer
        );

        // Define the work to do inside transaction
        const executeTransaction = async (transactionClient: DrizzleClient) => {
            // 1. PostgreSQL row-level lock
            await transactionClient.execute(sql`SELECT id FROM "Technician" WHERE id = ${technicianId} FOR UPDATE`);

            // 2. Atomic conflict checking
            const conflictCheck = await ConflictValidator.checkConflict(
                technicianId,
                new Date(bookingRecord.scheduledDate),
                bookingRecord.scheduledTime,
                bookingRecord.serviceId,
                bookingRecord.id,
                transactionClient
            );

            if (conflictCheck.hasConflict) {
                throw new Error(conflictCheck.error || 'Conflict detected');
            }

            // 3. Update the booking
            await transactionClient.update(booking)
                .set({
                    technicianId,
                    status: 'ASSIGNED',
                    reservedUntil: reservedUntil.toISOString(),
                    travelBuffer,
                    safetyBuffer,
                    updatedAt: new Date().toISOString(),
                    ...(additionalUpdateData || {}),
                })
                .where(eq(booking.id, bookingId));
        };

        try {
            if (tx) {
                // If transaction is already active, execute inside it
                await executeTransaction(tx);
            } else {
                // Otherwise, open a new transaction
                await db.transaction(async (newTx) => {
                    await executeTransaction(newTx);
                });
            }

            // --- OUTSIDE TRANSACTION LOGGING & SCHEDULING ---
            // 1. Log event
            await db.insert(bookingEvent).values({
                id: crypto.randomUUID(),
                bookingId,
                eventType: 'ASSIGNED',
                description,
                metadata: {
                    technicianId,
                    ...(metadata || {}),
                },
            });

            // 2. Revalidate schedule (conflicting bids cleanup and overlap check)
            await ScheduleRevalidator.revalidateSchedule(technicianId);

            // 3. Explicit availability sync
            await TechnicianAvailabilityService.syncFromBookingStatus(technicianId, 'ASSIGNED');

            logger.info(`Technician ${technicianId} successfully assigned to booking ${bookingId}`);
            return {
                success: true,
                message: `Technician successfully assigned: ${description}`,
            };
        } catch (error: any) {
            logger.error(`Error during booking assignment: ${error.message}`);
            return {
                success: false,
                message: error.message || 'Error occurred during assignment',
            };
        }
    }
}

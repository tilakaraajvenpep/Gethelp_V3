import { DrizzleClient, db } from '../../../db';
import { booking } from '../../../db/schema';
import { eq, and, gte, lte, inArray, ne } from 'drizzle-orm';

export class CapacityValidator {
    /**
     * Verifies if adding a new booking of a certain duration & buffers violates the technician's daily capacity limits.
     * Supports optional Drizzle transaction client.
     */
    static async validateCapacity(
        technicianId: string,
        scheduledDate: Date,
        duration: number,
        safetyBuffer: number,
        travelBuffer: number,
        excludeBookingId?: string,
        tx?: DrizzleClient
    ): Promise<{ valid: boolean; error?: string }> {
        const client = tx || db;

        // Fetch max daily capacity settings from the local tenant settings table
        const tenantRecord = await client.query.tenant.findFirst({
            columns: { maxDailyWorkMinutes: true }
        });

        const maxDailyMinutes = tenantRecord?.maxDailyWorkMinutes || 480;

        // Compute day bounds
        const startOfDay = new Date(scheduledDate);
        startOfDay.setUTCHours(0, 0, 0, 0);
        const endOfDay = new Date(scheduledDate);
        endOfDay.setUTCHours(23, 59, 59, 999);

        // Fetch same-day bookings
        const sameDayBookings = await client.query.booking.findMany({
            where: and(
                eq(booking.technicianId, technicianId),
                gte(booking.scheduledDate, startOfDay.toISOString()),
                lte(booking.scheduledDate, endOfDay.toISOString()),
                inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS']),
                excludeBookingId ? ne(booking.id, excludeBookingId) : undefined
            ),
            with: {
                service: true
            }
        });

        let totalBookedMinutes = 0;
        for (const B_exist of sameDayBookings) {
            const existDur = B_exist.baseDuration || 60;
            const existSaf = B_exist.safetyBuffer !== null ? B_exist.safetyBuffer : (B_exist.service?.bufferTime || 0);
            const existTrav = B_exist.travelBuffer !== null ? B_exist.travelBuffer : (B_exist.service?.travelBuffer || 30);
            totalBookedMinutes += (existDur + existSaf + existTrav);
        }

        const newReservedMinutes = duration + safetyBuffer + travelBuffer;

        if (totalBookedMinutes + newReservedMinutes > maxDailyMinutes) {
            return {
                valid: false,
                error: `Capacity limit exceeded: Technician has booked ${totalBookedMinutes} minutes today. Adding this booking (${newReservedMinutes} mins) would exceed their daily maximum of ${maxDailyMinutes} minutes.`
            };
        }

        return { valid: true };
    }
}

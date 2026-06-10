import { DrizzleClient, db } from '../../../db';
import { technician, technicianService, technicianAvailability } from '../../../db/schema';
import { eq, and } from 'drizzle-orm';
import { getDayOfWeek, isTimeInRange } from '../../../utils/helpers';

export class AvailabilityValidator {
    /**
     * Validates whether a technician is active, verified, available, provides the requested service,
     * and has a scheduled availability slot covering the requested scheduledTime.
     */
    static async validateAvailability(
        technicianId: string,
        scheduledDate: Date,
        scheduledTime: string,
        serviceId: string,
        tx?: DrizzleClient
    ): Promise<{ valid: boolean; error?: string }> {
        const client = tx || db;
        const dayOfWeek = getDayOfWeek(scheduledDate);

        const technicianRecord = await client.query.technician.findFirst({
            where: eq(technician.id, technicianId),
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
                        eq(technicianAvailability.isActive, true)
                    ),
                },
            },
        });

        if (!technicianRecord) {
            return { valid: false, error: 'Technician not found' };
        }

        if (technicianRecord.status !== 'ACTIVE') {
            return { valid: false, error: `Technician status is ${technicianRecord.status}, must be ACTIVE` };
        }

        if (!technicianRecord.isAvailable) {
            return { valid: false, error: 'Technician is currently marked as unavailable' };
        }

        if (!technicianRecord.isVerified) {
            return { valid: false, error: 'Technician is not verified' };
        }

        if (technicianRecord.technicianServices.length === 0) {
            return { valid: false, error: 'Technician does not provide this service or the service is inactive' };
        }

        const isAvailableAtTime = technicianRecord.technicianAvailabilities.some((avail: any) =>
            isTimeInRange(scheduledTime, avail.startTime, avail.endTime)
        );

        if (!isAvailableAtTime) {
            return {
                valid: false,
                error: `Technician is not scheduled to work during ${scheduledTime} on day of week ${dayOfWeek}`
            };
        }

        return { valid: true };
    }
}

import { runWithTenantDb } from '../db/context';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../db/schema';
import * as relations from '../db/relations';
import { config } from '../config';
import { getDayOfWeek, getWeekStartDate, isTimeInRange } from '../utils/helpers';
import { and, eq, or, isNull, inArray } from 'drizzle-orm';
import { LeaveUtils } from '../utils/leaveUtils';
import { ConflictValidator } from '../engines/technician-allocation/validators/ConflictValidator';
import { CapacityValidator } from '../engines/technician-allocation/validators/CapacityValidator';
import { TravelAvailabilityEngine } from '../engines/technician-allocation/schedulers/TravelAvailabilityEngine';

async function test() {
    const tenantId = 'demo-tenant-uuid'; // demo
    const serviceId = 'd0ba9d83-684a-4797-8374-2557e967d828'; // Standard Plumbing Fix

    const dbUrl = new URL(config.databaseUrl);
    const connectionString = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/gethelp_tenant_demo`;
    const pool = new Pool({ connectionString });
    const dbClient: any = drizzle(pool, { schema: { ...schema, ...relations } });

    await runWithTenantDb(dbClient, async () => {
        try {
            const scheduledDate = new Date('2026-06-11');
            const dayOfWeek = getDayOfWeek(scheduledDate);
            const targetWeekStart = getWeekStartDate(scheduledDate);
            const scheduledTime = '10:00';

            console.log('Parameters:');
            console.log(`- scheduledDate: ${scheduledDate.toISOString()}`);
            console.log(`- dayOfWeek: ${dayOfWeek}`);
            console.log(`- targetWeekStart: ${targetWeekStart.toISOString()}`);

            const techniciansList = await dbClient.query.technician.findMany({
                where: and(
                    eq(schema.technician.status, 'ACTIVE'),
                    eq(schema.technician.isAvailable, true),
                    eq(schema.technician.isVerified, true)
                ),
                with: {
                    technicianServices: {
                        where: and(
                            eq(schema.technicianService.serviceId, serviceId),
                            eq(schema.technicianService.isActive, true)
                        ),
                    },
                    technicianAvailabilities: {
                        where: and(
                            eq(schema.technicianAvailability.dayOfWeek, dayOfWeek),
                            or(
                                eq(schema.technicianAvailability.weekStartDate, targetWeekStart.toISOString()),
                                isNull(schema.technicianAvailability.weekStartDate)
                            )
                        ),
                    },
                    bookings: {
                        where: inArray(schema.booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS']),
                    }
                },
            });

            console.log(`\nFound ${techniciansList.length} technicians in query. Checking step-by-step logic:`);
            const duration = 60; // Standard Plumbing Fix baseDuration
            const safetyBuffer = 0;
            const travelBuffer = 30;

            for (const tech of techniciansList) {
                console.log(`\nTechnician: ${tech.firstName} ${tech.lastName} (${tech.id})`);
                console.log(`- technicianServices count: ${tech.technicianServices.length}`);
                
                // Step 0: Leave check
                const isBlockedByLeave = await LeaveUtils.isTechnicianOnLeaveOnDate(
                    tech.id,
                    scheduledDate,
                    scheduledTime,
                    duration,
                    safetyBuffer
                );
                console.log(`  - Leave check: isBlockedByLeave = ${isBlockedByLeave}`);

                // Step 1: Shift timing check
                let isAvailableAtTime = false;
                const overrideAvail = tech.technicianAvailabilities.find(
                    (avail: any) => avail.weekStartDate && new Date(avail.weekStartDate).getTime() === targetWeekStart.getTime()
                );
                const defaultAvail = tech.technicianAvailabilities.find(
                    (avail: any) => avail.weekStartDate === null
                );
                const resolvedAvail = overrideAvail || defaultAvail;
                console.log(`  - Availability found:`, resolvedAvail ? `Yes (Active: ${resolvedAvail.isActive}, range: ${resolvedAvail.startTime} - ${resolvedAvail.endTime})` : 'No');

                if (!resolvedAvail) {
                    isAvailableAtTime = isTimeInRange(scheduledTime, '09:00', '18:00');
                } else {
                    isAvailableAtTime = resolvedAvail.isActive && isTimeInRange(scheduledTime, resolvedAvail.startTime, resolvedAvail.endTime);
                }
                console.log(`  - Shift timing check: isAvailableAtTime = ${isAvailableAtTime}`);

                // Step 2: Conflict check
                const conflictCheck = await ConflictValidator.checkConflict(
                    tech.id,
                    scheduledDate,
                    scheduledTime,
                    serviceId,
                    undefined,
                    dbClient
                );
                console.log(`  - Conflict check: hasConflict = ${conflictCheck.hasConflict}, error = ${conflictCheck.error}`);

                // Step 3: Capacity check
                const capacityCheck = await CapacityValidator.validateCapacity(
                    tech.id,
                    scheduledDate,
                    duration,
                    safetyBuffer,
                    travelBuffer,
                    undefined,
                    dbClient
                );
                console.log(`  - Capacity check: valid = ${capacityCheck.valid}`);

                // Step 5: Travel availability calculation
                const travelResult = await TravelAvailabilityEngine.calculate(
                    tenantId,
                    {
                        id: tech.id,
                        latitude: tech.latitude ?? null,
                        longitude: tech.longitude ?? null,
                        lastLatitude: (tech as any).lastLatitude ?? null,
                        lastLongitude: (tech as any).lastLongitude ?? null,
                        lastLocationAt: (tech as any).lastLocationAt ?? null,
                    },
                    null, // lat
                    null, // lng
                    scheduledDate,
                    scheduledTime
                );
                console.log(`  - Travel check: travelMinutes = ${travelResult.travelMinutes}, distanceKm = ${travelResult.distanceKm}, limitMaxTravelMinutes = ${(tech as any).maxTravelMinutes}`);
            }

        } catch (err) {
            console.error('Error in test:', err);
        }
    });

    await pool.end();
    process.exit(0);
}

test();

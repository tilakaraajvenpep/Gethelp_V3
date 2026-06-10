import { Response } from 'express';
import crypto from 'crypto';
import { db } from '../db';
import { technicianLeave, technician, booking } from '../db/schema';
import { eq, and, asc, gte, lt, inArray } from 'drizzle-orm';
import { TenantRequest } from '../middleware/tenant';
import logger from '../config/logger';
import { normalizeDateUTC, isTimeIntervalOverlapping, parseTimeToMinutes, formatDateYYYYMMDD } from '../utils/helpers';
import WebSocketService from '../services/WebSocketService';

class TechnicianLeaveController {
    /**
     * Get leaves for a technician with date or month query filters
     */
    async getLeaves(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id: technicianId } = req.params;
            const { month, date } = req.query;

            let whereClause = eq(technicianLeave.technicianId, technicianId);

            if (date) {
                const targetDate = normalizeDateUTC(new Date(date as string));
                whereClause = and(whereClause, eq(technicianLeave.leaveDate, targetDate.toISOString())) as any;
            } else if (month) {
                // month format: YYYY-MM or MM
                const yearStr = (month as string).includes('-') 
                    ? (month as string).split('-')[0] 
                    : new Date().getFullYear().toString();
                const monthStr = (month as string).includes('-') 
                    ? (month as string).split('-')[1] 
                    : (month as string);
                
                const start = new Date(Date.UTC(parseInt(yearStr), parseInt(monthStr) - 1, 1, 0, 0, 0, 0));
                const end = new Date(Date.UTC(parseInt(yearStr), parseInt(monthStr), 1, 0, 0, 0, 0)); // Start of next month
                
                whereClause = and(
                    whereClause,
                    gte(technicianLeave.leaveDate, start.toISOString()),
                    lt(technicianLeave.leaveDate, end.toISOString())
                ) as any;
            }

            const leaves = await db.query.technicianLeave.findMany({
                where: whereClause,
                orderBy: [asc(technicianLeave.leaveDate)],
            });

            res.json({
                success: true,
                data: leaves,
            });
        } catch (error: any) {
            logger.error('Get leaves error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Create a new leave block for a technician
     */
    async createLeave(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id: technicianId } = req.params;
            const { leaveDate, reason, isFullDay, startTime, endTime } = req.body;

            if (!leaveDate) {
                res.status(400).json({
                    success: false,
                    error: 'leaveDate is required.',
                });
                return;
            }

            const normalizedDate = normalizeDateUTC(new Date(leaveDate));

            // Validate that leave date is in the present or future
            const today = normalizeDateUTC(new Date());
            if (normalizedDate < today) {
                res.status(400).json({
                    success: false,
                    error: 'Cannot apply for leave on a past date. Please select today or a future date.',
                });
                return;
            }

            // Verify technician exists
            const techRecord = await db.query.technician.findFirst({
                where: eq(technician.id, technicianId),
                columns: { id: true }
            });

            if (!techRecord) {
                res.status(404).json({
                    success: false,
                    error: 'Technician not found.'
                });
                return;
            }

            // 1. Validate partial leaves time bounds
            let leaveStartMin = 0;
            let leaveEndMin = 1440;
            if (!isFullDay) {
                if (!startTime || !endTime) {
                    res.status(400).json({
                        success: false,
                        error: 'startTime and endTime are required for partial leaves.',
                    });
                    return;
                }
                
                leaveStartMin = parseTimeToMinutes(startTime);
                leaveEndMin = parseTimeToMinutes(endTime);

                if (leaveStartMin >= leaveEndMin) {
                    res.status(400).json({
                        success: false,
                        error: 'endTime must be later than startTime.',
                    });
                    return;
                }
            }

            // 2. Active Booking Conflict Safeguard
            // Find bookings scheduled on this exact date that are ACTIVE
            const activeBookings = await db.query.booking.findMany({
                where: and(
                    eq(booking.technicianId, technicianId),
                    eq(booking.scheduledDate, normalizedDate.toISOString()),
                    inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'])
                )
            });

            const conflicts = [];
            for (const bRecord of activeBookings) {
                if (isFullDay) {
                    // Full day leave conflicts with ANY booking on that date
                    conflicts.push(bRecord);
                } else {
                    // Check if proposed partial leave overlaps booking's actual duration range
                    const bookingStartMin = parseTimeToMinutes(bRecord.scheduledTime);
                    const bookingEndMin = bookingStartMin + bRecord.baseDuration + (bRecord.safetyBuffer || 0);
                    
                    if (isTimeIntervalOverlapping(bookingStartMin, bookingEndMin, leaveStartMin, leaveEndMin)) {
                        conflicts.push(bRecord);
                    }
                }
            }

            if (conflicts.length > 0) {
                res.status(400).json({
                    success: false,
                    error: `Cannot apply for leave. You have ${conflicts.length} active booking(s) scheduled during this leave period. Please reschedule or reassign them first.`,
                });
                return;
            }

            // 3. Overlapping Leaves Validation
            // Fetch existing leaves for the technician on the same day
            const existingLeaves = await db.query.technicianLeave.findMany({
                where: and(
                    eq(technicianLeave.technicianId, technicianId),
                    eq(technicianLeave.leaveDate, normalizedDate.toISOString())
                )
            });

            for (const existing of existingLeaves) {
                if (existing.isFullDay || isFullDay) {
                    // If a full-day leave already exists or we want to make it full-day, it overlaps instantly
                    res.status(400).json({
                        success: false,
                        error: 'A leave block already exists on this day.',
                    });
                    return;
                } else {
                    // Check if proposed partial leave overlaps existing partial leave range
                    const existingStartMin = parseTimeToMinutes(existing.startTime!);
                    const existingEndMin = parseTimeToMinutes(existing.endTime!);

                    if (isTimeIntervalOverlapping(existingStartMin, existingEndMin, leaveStartMin, leaveEndMin)) {
                        res.status(400).json({
                            success: false,
                            error: `Overlaps with an existing leave block from ${existing.startTime} to ${existing.endTime}.`,
                        });
                        return;
                    }
                }
            }

            // 4. Create the leave record
            const newLeaveId = crypto.randomUUID();
            const newLeaveRecord = {
                id: newLeaveId,
                technicianId,
                leaveDate: normalizedDate.toISOString(),
                reason: reason || null,
                isFullDay: !!isFullDay,
                startTime: isFullDay ? null : startTime,
                endTime: isFullDay ? null : endTime,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            };

            await db.insert(technicianLeave).values(newLeaveRecord);

            // Emit real-time WebSocket sync update
            WebSocketService.broadcast({
                event: 'TECHNICIAN_LEAVE_UPDATED',
                data: {
                    technicianId,
                    leaveDate: normalizedDate.toISOString().split('T')[0],
                    action: 'create',
                    leaveId: newLeaveId
                }
            });

            res.status(201).json({
                success: true,
                data: newLeaveRecord,
                message: 'Leave schedule blocked successfully.',
            });
        } catch (error: any) {
            logger.error('Create leave error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Delete a specific leave block
     */
    async deleteLeave(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id: technicianId, leaveId } = req.params;

            const existing = await db.query.technicianLeave.findFirst({
                where: and(
                    eq(technicianLeave.id, leaveId),
                    eq(technicianLeave.technicianId, technicianId),
                )
            });

            if (!existing) {
                res.status(404).json({
                    success: false,
                    error: 'Leave block not found.',
                });
                return;
            }

            await db.delete(technicianLeave).where(eq(technicianLeave.id, leaveId));

            // Emit real-time WebSocket sync update
            WebSocketService.broadcast({
                event: 'TECHNICIAN_LEAVE_UPDATED',
                data: {
                    technicianId,
                    leaveDate: formatDateYYYYMMDD(existing.leaveDate),
                    action: 'delete',
                    leaveId
                }
            });

            res.json({
                success: true,
                message: 'Leave block removed and availability restored successfully.',
            });
        } catch (error: any) {
            logger.error('Delete leave error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
}

export default new TechnicianLeaveController();

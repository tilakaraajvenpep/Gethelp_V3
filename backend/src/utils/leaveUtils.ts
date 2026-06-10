import { db } from '../db';
import { technicianLeave as technicianLeaveTable } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { normalizeDateUTC, parseTimeToMinutes, isTimeIntervalOverlapping } from './helpers';
import logger from '../config/logger';

export class LeaveUtils {
    /**
     * Central utility to check if a technician is on leave on a given date and time range.
     * Enforces UTC-normalized dates and timezone-safe mathematical interval checks.
     * 
     * @param technicianId The database ID of the technician.
     * @param date The calendar date to check.
     * @param scheduledTime Optional time string (format 'HH:mm') to validate slot-specific leaves.
     * @param duration Optional duration of the slot/booking in minutes.
     * @param buffer Optional safety/travel buffer in minutes.
     */
    static async isTechnicianOnLeaveOnDate(
        technicianId: string,
        date: Date,
        scheduledTime?: string,
        duration?: number,
        buffer?: number
    ): Promise<boolean> {
        try {
            const targetDateUTC = normalizeDateUTC(date);

            // Fetch any leaves for the technician on this exact UTC midnight date
            const leaves = await db.query.technicianLeave.findMany({
                where: and(
                    eq(technicianLeaveTable.technicianId, technicianId),
                    eq(technicianLeaveTable.leaveDate, targetDateUTC.toISOString())
                )
            });

            if (leaves.length === 0) {
                return false;
            }

            // 1. Full-Day Leave Check (Highest priority)
            const hasFullDayLeave = leaves.some(l => l.isFullDay);
            if (hasFullDayLeave) {
                return true;
            }

            // 2. Partial Leave Overlap Check (if time range provided)
            if (scheduledTime) {
                const startMinutes = parseTimeToMinutes(scheduledTime);
                const blockDuration = (duration || 60) + (buffer || 0);
                const endMinutes = startMinutes + blockDuration;

                return leaves.some(l => {
                    if (l.isFullDay || !l.startTime || !l.endTime) {
                        return false;
                    }
                    const leaveStartMin = parseTimeToMinutes(l.startTime);
                    const leaveEndMin = parseTimeToMinutes(l.endTime);

                    return isTimeIntervalOverlapping(startMinutes, endMinutes, leaveStartMin, leaveEndMin);
                });
            }

            // If no specific time was queried and there are active leave records (even partial),
            // we default to true if checking general date-level presence, or false otherwise.
            // But usually, we only call without scheduledTime if checking full day, or if we want to check if they have ANY leave block on that day.
            // Let's return true if there's any leave block on that date when no slot time is provided.
            return true;
        } catch (error: any) {
            logger.error(`Error in isTechnicianOnLeaveOnDate for tech ${technicianId}:`, error);
            return false;
        }
    }

    /**
     * Check if a technician is on leave at the current moment (today, localized to Indian Standard Time 'Asia/Kolkata').
     */
    static async isTechnicianOnLeaveToday(technicianId: string): Promise<boolean> {
        try {
            // Localized "Today" calculation matching 'Asia/Kolkata' timezone offset (+5:30)
            const localDate = new Date(Date.now() + (5.5 * 60 * 60 * 1000));
            const targetDateUTC = normalizeDateUTC(localDate);

            const leaves = await db.query.technicianLeave.findMany({
                where: and(
                    eq(technicianLeaveTable.technicianId, technicianId),
                    eq(technicianLeaveTable.leaveDate, targetDateUTC.toISOString())
                )
            });

            if (leaves.length === 0) {
                return false;
            }

            // If full day leave exists, they are on leave
            const hasFullDayLeave = leaves.some(l => l.isFullDay);
            if (hasFullDayLeave) {
                return true;
            }

            // Check current time overlap for partial leaves
            const hours = localDate.getUTCHours().toString().padStart(2, '0');
            const minutes = localDate.getUTCMinutes().toString().padStart(2, '0');
            const currentTimeStr = `${hours}:${minutes}`;
            const currentMin = parseTimeToMinutes(currentTimeStr);

            return leaves.some(l => {
                if (l.isFullDay || !l.startTime || !l.endTime) {
                    return false;
                }
                const leaveStartMin = parseTimeToMinutes(l.startTime);
                const leaveEndMin = parseTimeToMinutes(l.endTime);

                return currentMin >= leaveStartMin && currentMin < leaveEndMin;
            });
        } catch (error: any) {
            logger.error(`Error in isTechnicianOnLeaveToday for tech ${technicianId}:`, error);
            return false;
        }
    }
}

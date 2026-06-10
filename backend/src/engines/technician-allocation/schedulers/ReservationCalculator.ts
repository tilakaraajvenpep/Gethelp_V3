import { formatDateYYYYMMDD } from '../../../utils/helpers';

export interface ReservationDates {
    scheduledStart: Date;
    reservedUntil: Date;
    totalDurationMinutes: number;
    travelBuffer: number;
    safetyBuffer: number;
    baseDuration: number;
}

export class ReservationCalculator {
    /**
     * Combines baseDuration, safetyBuffer, and travelBuffer to construct precise scheduledStart and reservedUntil dates.
     */
    static calculate(
        scheduledDate: Date | string,
        scheduledTime: string,
        baseDuration: number = 60,
        safetyBuffer: number = 0,
        travelBuffer: number = 30
    ): ReservationDates {
        const duration = baseDuration || 60;
        const safety = safetyBuffer || 0;
        const travel = travelBuffer !== undefined ? travelBuffer : 30;
        const totalDuration = duration + safety + travel;

        const yyyymmdd = formatDateYYYYMMDD(scheduledDate);
        // Timezone is +05:30 matching the existing codebase
        const scheduledStart = new Date(`${yyyymmdd}T${scheduledTime}:00+05:30`);
        const reservedUntil = new Date(scheduledStart.getTime() + totalDuration * 60 * 1000);

        return {
            scheduledStart,
            reservedUntil,
            totalDurationMinutes: totalDuration,
            travelBuffer: travel,
            safetyBuffer: safety,
            baseDuration: duration,
        };
    }
}

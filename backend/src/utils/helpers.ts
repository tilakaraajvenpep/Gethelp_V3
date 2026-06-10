/**
 * Generate a unique booking number
 */
export const generateBookingNumber = (): string => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `BK${timestamp}${random}`;
};

/**
 * Format currency
 */
export const formatCurrency = (amount: number, currency: string = 'INR'): string => {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency,
    }).format(amount);
};

/**
 * Calculate percentage
 */
export const calculatePercentage = (value: number, percentage: number): number => {
    return (value * percentage) / 100;
};

/**
 * Round to 2 decimal places
 */
export const roundToTwo = (num: number): number => {
    return Math.round((num + Number.EPSILON) * 100) / 100;
};

/**
 * Parse time string (HH:mm) to minutes since midnight
 */
export const parseTimeToMinutes = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
};

/**
 * Format minutes to time string (HH:mm)
 */
export const formatMinutesToTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
};

/**
 * Check if current time is within time range
 */
export const isTimeInRange = (currentTime: string, startTime: string, endTime: string): boolean => {
    const current = parseTimeToMinutes(currentTime);
    const start = parseTimeToMinutes(startTime);
    const end = parseTimeToMinutes(endTime);

    if (start <= end) {
        return current >= start && current <= end;
    } else {
        // Handle overnight ranges
        return current >= start || current <= end;
    }
};

/**
 * Get day of week (0 = Sunday, 6 = Saturday)
 */
export const getDayOfWeek = (date: Date): number => {
    return date.getDay();
};

/**
 * Sanitize phone number
 */
export const sanitizePhoneNumber = (phone: string): string => {
    return phone.replace(/\D/g, '');
};

/**
 * Validate email
 */
export const isValidEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
};

/**
 * Validate phone number (Indian format)
 */
export const isValidPhoneNumber = (phone: string): boolean => {
    const phoneRegex = /^[6-9]\d{9}$/;
    return phoneRegex.test(sanitizePhoneNumber(phone));
};

/**
 * Sleep utility for delays
 */
export const sleep = (ms: number): Promise<void> => {
    return new Promise((resolve) => setTimeout(resolve, ms));
};

/**
 * Get standardized week start date: Monday UTC Midnight (00:00:00.000Z)
 * This eliminates timezone offsets and ensures consistent week anchoring globally.
 */
export const getWeekStartDate = (date: Date): Date => {
    const d = new Date(date);
    // getUTCDay: 0 = Sunday, 1 = Monday, ..., 6 = Saturday
    const day = d.getUTCDay();
    // Monday is 1. If Sunday (0), subtract 6 days. Otherwise subtract (day - 1) days.
    const daysToSubtract = day === 0 ? 6 : day - 1;
    
    return new Date(Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth(),
        d.getUTCDate() - daysToSubtract,
        0, 0, 0, 0
    ));
};

/**
 * Normalize date to UTC Midnight (00:00:00.000Z)
 */
export const normalizeDateUTC = (date: Date): Date => {
    const d = new Date(date);
    return new Date(Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth(),
        d.getUTCDate(),
        0, 0, 0, 0
    ));
};

/**
 * Check if two time intervals overlap mathematically:
 * Interval A: [startAMin, endAMin]
 * Interval B: [startBMin, endBMin]
 * Overlap formula: startAMin < endBMin && endAMin > startBMin
 */
export const isTimeIntervalOverlapping = (
    startAMin: number,
    endAMin: number,
    startBMin: number,
    endBMin: number
): boolean => {
    return startAMin < endBMin && endAMin > startBMin;
};

/**
 * Extract YYYY-MM-DD date string timezone-safely from a Date object or string.
 * If a string is passed, directly extracts the leading YYYY-MM-DD.
 * If a Date is passed, formats it using local calendar components.
 */
export const formatDateYYYYMMDD = (date: Date | string): string => {
    if (typeof date === 'string') {
        const match = date.match(/^\d{4}-\d{2}-\d{2}/);
        if (match) return match[0];
    }
    const d = new Date(date);
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
};

import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezone);

const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns the current time in IST
 */
export const getNowIST = (date?: Date | string) => {
    return dayjs(date).tz(IST_TIMEZONE);
};

/**
 * Returns a UTC Date object representing 00:00:00 IST for "Today"
 */
export const getISTMidnightToday = () => {
    return dayjs().tz(IST_TIMEZONE).startOf('day').toDate();
};

/**
 * Parses a date string (YYYY-MM-DD) and returns a UTC Date at 00:00:00 IST
 */
export const parseToISTMidnight = (dateStr: string) => {
    return dayjs.tz(dateStr, IST_TIMEZONE).startOf('day').toDate();
};

/**
 * Parses a date string (YYYY-MM-DD) and returns a UTC Date at 23:59:59.999 IST
 */
export const parseToISTEndOfDay = (dateStr: string) => {
    return dayjs.tz(dateStr, IST_TIMEZONE).endOf('day').toDate();
};

// The server runs in UTC, so every display format must convert to IST first:
// stored IST midnights are 18:30 UTC on the previous day.

/**
 * Formats a date for display (DD-MM-YYYY)
 */
export const formatDisplayDate = (date: Date | string) => {
    return dayjs(date).tz(IST_TIMEZONE).format('DD-MM-YYYY');
};

/**
 * Formats a date for WhatsApp/Logs (DD Mon YYYY)
 */
export const formatShortDate = (date: Date | string) => {
    return dayjs(date).tz(IST_TIMEZONE).format('DD MMM YYYY');
};

/**
 * Calculates expiry date based on duration.
 * Set to 23:59:59 IST of the end day.
 */
export const calculateMembershipExpiry = (startDate: Date, months: number, days: number) => {
    let date = dayjs(startDate).tz(IST_TIMEZONE);

    if (months > 0) {
        date = date.add(months, 'month').subtract(1, 'day');
    } else {
        date = date.add(days - 1, 'day');
    }

    return date.endOf('day').toDate();
};

// Aliases for dashboard and older code compatibility
export const utcStartOfDay = (d: Date = new Date()) => dayjs(d).tz(IST_TIMEZONE).startOf('day').toDate();
export const utcStartOfMonth = (d: Date = new Date()) => dayjs(d).tz(IST_TIMEZONE).startOf('month').toDate();
export const addUtcDays = (d: Date, days: number) => dayjs(d).tz(IST_TIMEZONE).add(days, 'day').toDate();
export const startOfPreviousMonth = (d: Date = new Date()) =>
    dayjs(d).tz(IST_TIMEZONE).subtract(1, 'month').startOf('month').toDate();
/** Exclusive end of last-month MTD (same calendar day last month, fully included). */
export const lastMtdEndExclusive = (d: Date = new Date()) =>
    dayjs(d).tz(IST_TIMEZONE).subtract(1, 'month').add(1, 'day').startOf('day').toDate();
export const startOfMonthMonthsAgo = (monthsAgo: number, d: Date = new Date()) =>
    dayjs(d).tz(IST_TIMEZONE).startOf('month').subtract(monthsAgo, 'month').toDate();
export const endOfIstDayExclusive = (d: Date | string) =>
    dayjs.tz(d, IST_TIMEZONE).add(1, 'day').startOf('day').toDate();
export const formatDateDDMonYYY = (date: Date | string) => dayjs(date).tz(IST_TIMEZONE).format('DD MMM YYYY');
export const formatDDMMYYYY = (date: Date | string) => dayjs(date).tz(IST_TIMEZONE).format('DD-MM-YYYY');
export const parseDateToUTCMidnight = (dateStr: string) => parseToISTMidnight(dateStr);
export const textParam = (value: any) => ({
    type: 'text',
    text: String(value),
});

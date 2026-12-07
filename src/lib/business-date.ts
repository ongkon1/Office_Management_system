import { localParts } from '@/lib/calculation/instants';

export const BUSINESS_TIMEZONE = 'Asia/Dhaka';

/** Current local calendar date used by operational workflows. */
export function businessToday(now = new Date()): string {
  return localParts(now.toISOString(), BUSINESS_TIMEZONE).date;
}

export function isCalendarMonth(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);
}

export function calendarMonthRange(on = businessToday()) {
  const from = `${on.slice(0, 7)}-01`;
  const nextMonth = new Date(`${from}T00:00:00.000Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1, 0);
  return { from, to: nextMonth.toISOString().slice(0, 10) };
}

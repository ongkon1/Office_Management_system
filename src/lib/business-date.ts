import { localParts } from '@/lib/calculation/instants';
import { addDays } from '@/lib/format';

export const BUSINESS_TIMEZONE = 'Asia/Dhaka';

/** Current local calendar date used by operational workflows. */
export function businessToday(now = new Date()): string {
  return localParts(now.toISOString(), BUSINESS_TIMEZONE).date;
}

export function calendarMonthRange(on = businessToday()) {
  const from = `${on.slice(0, 7)}-01`;
  const nextMonth = new Date(`${from}T00:00:00.000Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  return { from, to: addDays(nextMonth.toISOString().slice(0, 10), -1) };
}

import { addDays, localParts, localToUtc, parseLocalDate, toLocalDate } from "@/lib/time";
import type { TimeWindow } from "@/lib/turnaround";
import { DISPATCH } from "./limits";

// The day of the dispatcher (docs/tervek/pi-teszt.md, "Mikor fut"): from 03:00
// to 03:00 of the next day, Budapest time.

function dayStart(day: string): Date {
  const { year, month, day: date } = parseLocalDate(day)!;
  return localToUtc(year, month, date, DISPATCH.dayStartHour, 0);
}

export const dispatchRange = (day: string): TimeWindow => ({ start: dayStart(day), end: dayStart(addDays(day, 1)) });

/** The day an instant belongs to: before 03:00 still the one before. */
export function dispatchDayOf(instant: Date): string {
  const today = toLocalDate(instant);
  return localParts(instant).hour < DISPATCH.dayStartHour ? addDays(today, -1) : today;
}

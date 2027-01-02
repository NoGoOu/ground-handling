import { daysBetween } from "@/lib/qualifications";
import { addDays, toLocalDate } from "@/lib/time";
import { isHoliday, type CalendarDays } from "./holidays";

// Which past day stands for a day to come, whose flights are not known yet
// (docs/spec/beosztas-keszito.md, "A beosztás elkészítése";
// docs/tervek/szerver.md, "A mintanap"). Pure.

/** How many weeks back a day with flights is looked for, to stand for a day to come. */
export const SOURCE_WEEKS = 16;

/** A day with fewer flights than this share of the busiest one of its weekday is an incomplete one. */
export const FULL_DAY_PERCENT = 60;

export interface ScheduledFlight {
  sta: Date | null;
  std: Date | null;
  arrivalCancelled: boolean;
  departureCancelled: boolean;
}

/** How many flights each day has; one that stays overnight counts on both of its days, a cancelled part on none. */
export function flightsPerDay(flights: readonly ScheduledFlight[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const flight of flights) {
    const times = [flight.arrivalCancelled ? null : flight.sta, flight.departureCancelled ? null : flight.std];
    for (const day of new Set(times.filter((t): t is Date => !!t).map(toLocalDate))) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return counts;
}

/**
 * The days of the same weekday that are over and had flights, in the order
 * they are tried: the first one with work stands for the day. The full days
 * come first, then the incomplete ones, then the holidays (unless the day
 * itself is one), the latest first in each.
 */
export function sourceDays(day: string, today: string, calendar: CalendarDays, flights: ReadonlyMap<string, number>): string[] {
  const latest = addDays(day, -7 * Math.ceil((daysBetween(today, day) + 1) / 7));
  const count = (d: string) => flights.get(d) ?? 0;
  const days = Array.from({ length: SOURCE_WEEKS }, (_, week) => addDays(latest, -7 * week)).filter((d) => count(d) > 0);
  const busiest = Math.max(0, ...days.map(count));
  const forHoliday = isHoliday(day, calendar);
  const rank = (d: string) => (!forHoliday && isHoliday(d, calendar) ? 2 : count(d) * 100 < busiest * FULL_DAY_PERCENT ? 1 : 0);
  return [0, 1, 2].flatMap((r) => days.filter((d) => rank(d) === r));
}

import { daysBetween } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import { isHoliday, type CalendarDays } from "./holidays";

// Which past day stands for a day to come, whose flights are not known yet
// (docs/spec/beosztas-keszito.md, "A beosztás elkészítése"). Pure.

/** How many weeks back a day with flights is looked for, to stand for a day to come. */
export const SOURCE_WEEKS = 8;

/**
 * The days of the same weekday that are over, in the order they are tried: the
 * first one with flights stands for the day. The latest comes first, but a
 * holiday only after all the others, unless the day itself is one
 * (docs/tervek/szerver.md, "Publikálás visszavonása a tesztben").
 */
export function sourceDays(day: string, today: string, calendar: CalendarDays): string[] {
  const latest = addDays(day, -7 * Math.ceil((daysBetween(today, day) + 1) / 7));
  const days = Array.from({ length: SOURCE_WEEKS }, (_, week) => addDays(latest, -7 * week));
  if (isHoliday(day, calendar)) return days;
  return [...days.filter((d) => !isHoliday(d, calendar)), ...days.filter((d) => isHoliday(d, calendar))];
}

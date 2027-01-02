import { addDays, parseLocalDate, weekdayIndex } from "@/lib/time";

// The general working order (docs/spec/beosztas-keszito.md, "Munkajogi
// keretek"): the holidays of the law (Mt. 102. § (1)), and the kept list of
// the days that differ, such as the workdays moved by the yearly decree. Days
// are "YYYY-MM-DD"; pure functions.

export type CalendarDayKind = "HOLIDAY" | "REST_DAY" | "WORKDAY";

/** The days that differ from the holidays of the law and from Monday–Friday. */
export type CalendarDays = ReadonlyMap<string, CalendarDayKind>;

/** Easter Sunday of the Gregorian calendar (Meeus/Jones/Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The first year December 24 is a holiday (2026. évi LXXII. törvény). */
const CHRISTMAS_EVE_FROM = 2026;

/** The holidays of the law in a year, in order. */
export function statutoryHolidays(year: number): string[] {
  const easter = easterSunday(year);
  return [
    `${year}-01-01`,
    `${year}-03-15`,
    addDays(easter, -2),
    addDays(easter, 1),
    `${year}-05-01`,
    addDays(easter, 50),
    `${year}-08-20`,
    `${year}-10-23`,
    `${year}-11-01`,
    ...(year >= CHRISTMAS_EVE_FROM ? [`${year}-12-24`] : []),
    `${year}-12-25`,
    `${year}-12-26`,
  ].sort();
}

/** Whether the day is a holiday; the kept list goes before the law. A rest day moved by the decree is not one. */
export function isHoliday(day: string, calendar: CalendarDays): boolean {
  const kind = calendar.get(day);
  return kind ? kind === "HOLIDAY" : statutoryHolidays(parseLocalDate(day)!.year).includes(day);
}

/** Whether the day is a workday in the general working order; the kept list goes before the law. */
export function isGeneralWorkday(day: string, calendar: CalendarDays): boolean {
  const kind = calendar.get(day);
  if (kind) return kind === "WORKDAY";
  return weekdayIndex(day) < 5 && !isHoliday(day, calendar);
}

/** The workdays of the general working order from the first day to the last, both included. */
export function generalWorkdays(first: string, last: string, calendar: CalendarDays): number {
  let count = 0;
  for (let day = first; day <= last; day = addDays(day, 1)) if (isGeneralWorkday(day, calendar)) count++;
  return count;
}

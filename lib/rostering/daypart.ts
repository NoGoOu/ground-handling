import { addDays, localParts, localToUtc, parseLocalDate, toLocalDate } from "@/lib/time";
import { LABOUR } from "./limits";
import { DAYPARTS, type Daypart } from "./settings";

// The parts of the day by the start of the shift
// (docs/tervek/beosztas-keszito.md, "A dolgozó beállításai"). A shift may start
// at any time; it counts to the part whose band is nearest to its start.

const HOUR = 60;
const DAY_MINUTES = 24 * HOUR;

/** From–to in minutes from midnight, the end not included. */
export const DAYPART_BANDS: Record<Daypart, { from: number; to: number }> = {
  MORNING: { from: 4 * HOUR, to: 6 * HOUR },
  DAYTIME: { from: 9 * HOUR, to: 11 * HOUR },
  AFTERNOON: { from: 13 * HOUR, to: 16 * HOUR },
  NIGHT: { from: 18 * HOUR, to: 20 * HOUR },
};

/**
 * The shift of a place nobody's flights ask for: 19:00–07:00 at night
 * (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése"); in the other
 * parts eight hours from the start of the band (placeholder).
 */
export const DEFAULT_SHIFTS: Record<Daypart, { start: number; minutes: number }> = {
  MORNING: { start: DAYPART_BANDS.MORNING.from, minutes: LABOUR.fullDayMinutes },
  DAYTIME: { start: DAYPART_BANDS.DAYTIME.from, minutes: LABOUR.fullDayMinutes },
  AFTERNOON: { start: DAYPART_BANDS.AFTERNOON.from, minutes: LABOUR.fullDayMinutes },
  NIGHT: { start: 19 * HOUR, minutes: 12 * HOUR },
};

/** The distance of a time from a band, around the clock. */
function distance(minutes: number, band: { from: number; to: number }): number {
  if (minutes >= band.from && minutes < band.to) return 0;
  const around = (a: number, b: number) => Math.min((a - b + DAY_MINUTES) % DAY_MINUTES, (b - a + DAY_MINUTES) % DAY_MINUTES);
  return Math.min(around(minutes, band.from), around(minutes, band.to - 1));
}

export function daypartOfMinutes(minutes: number): Daypart {
  return DAYPARTS.reduce((best, part) => (distance(minutes, DAYPART_BANDS[part]) < distance(minutes, DAYPART_BANDS[best]) ? part : best));
}

export function daypartOf(start: Date): Daypart {
  const { hour, minute } = localParts(start);
  return daypartOfMinutes(hour * HOUR + minute);
}

/** The instant of a wall-clock time on the day; 24:00 and later are on the next day. */
export function atMinutes(day: string, minutes: number): Date {
  const date = parseLocalDate(addDays(day, Math.floor(minutes / DAY_MINUTES)))!;
  const rest = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return localToUtc(date.year, date.month, date.day, Math.floor(rest / HOUR), rest % HOUR);
}

/** A shift from wall-clock times. On the night the clocks go back it ends an hour earlier rather than pass the legal length. */
export function shiftAt(day: string, start: number, end: number): { day: string; start: Date; end: Date } {
  const from = atMinutes(day, start);
  const to = atMinutes(day, end > start ? end : end + DAY_MINUTES);
  const wall = (end > start ? end : end + DAY_MINUTES) - start;
  const longest = wall <= LABOUR.maxDailyMinutes ? LABOUR.maxDailyMinutes : wall;
  return { day, start: from, end: new Date(Math.min(to.getTime(), from.getTime() + longest * 60_000)) };
}

export function defaultShift(day: string, daypart: Daypart) {
  const { start, minutes } = DEFAULT_SHIFTS[daypart];
  return shiftAt(day, start, (start + minutes) % DAY_MINUTES);
}

/** The same wall-clock time some days later. */
export function moveDays(instant: Date, days: number): Date {
  const { hour, minute } = localParts(instant);
  return atMinutes(addDays(toLocalDate(instant), days), hour * HOUR + minute);
}

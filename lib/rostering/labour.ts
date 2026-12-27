import { addDays, weekdayIndex } from "@/lib/time";
import { generalWorkdays, isGeneralWorkday, type CalendarDays } from "./holidays";
import { LABOUR } from "./limits";

// The check of a roster against the labour code (docs/tervek/beosztas-keszito.md,
// "Munkajogi keretek"). Pure functions; the limits are in limits.ts, the break
// inside a shift is a rule of the position (lib/planning/position.ts).
//
// - A shift belongs to the day it starts on, so a night shift makes its first
//   day a workday.
// - Lengths and rests are real time: the night the clocks go back is an hour
//   longer.

const MINUTE_MS = 60_000;

/** One shift of one person; a TRN day too. */
export interface WorkShift {
  /** The local day it starts on. */
  day: string;
  start: Date;
  end: Date;
}

export type LabourRule = "DAILY_MIN" | "DAILY_MAX" | "DAILY_REST" | "CONSECUTIVE" | "SUNDAY" | "WEEKLY_AVERAGE" | "REST_DAYS";
export const LABOUR_RULES: readonly LabourRule[] = ["DAILY_MIN", "DAILY_MAX", "DAILY_REST", "CONSECUTIVE", "SUNDAY", "WEEKLY_AVERAGE", "REST_DAYS"];

export interface LabourSettings {
  dailyRestMinutes: number;
  breakIsWork: boolean;
}

export const lengthOf = (shift: { start: Date; end: Date }) => (shift.end.getTime() - shift.start.getTime()) / MINUTE_MS;

/** The break a shift of this length needs. */
export function breakMinutesOf(length: number): number {
  return (length > LABOUR.breakAfterMinutes ? LABOUR.breakMinutes : 0) + (length > LABOUR.extraBreakAfterMinutes ? LABOUR.extraBreakMinutes : 0);
}

/** The working time of a shift: without the break, unless that counts too. */
export function workMinutesOf(shift: { start: Date; end: Date }, settings: Pick<LabourSettings, "breakIsWork">): number {
  const length = lengthOf(shift);
  return settings.breakIsWork ? length : length - breakMinutesOf(length);
}

const byStart = (a: WorkShift, b: WorkShift) => a.start.getTime() - b.start.getTime();
const restBetween = (a: WorkShift, b: WorkShift) => (b.start.getTime() - a.end.getTime()) / MINUTE_MS;

/** The rests, in time order, that are too short; each named by the day of the later shift. */
function shortRests(sorted: readonly WorkShift[], minimum: number): string[] {
  const rests = sorted.slice(1).map((shift, i) => ({ day: shift.day, minutes: restBetween(sorted[i], shift) }));
  return rests
    .filter(
      (rest, i) =>
        rest.minutes < minimum ||
        // A shorter rest is allowed only when the two in a row make up for it.
        (rest.minutes < LABOUR.dailyRestMinutes && i > 0 && rest.minutes + rests[i - 1].minutes < LABOUR.twoRestsMinutes) ||
        (rest.minutes < LABOUR.dailyRestMinutes && i + 1 < rests.length && rest.minutes + rests[i + 1].minutes < LABOUR.twoRestsMinutes),
    )
    .map((rest) => rest.day);
}

/** The workdays in a row the day is part of, when it is worked. */
function runAround(days: ReadonlySet<string>, day: string): number {
  let count = 1;
  for (let d = addDays(day, -1); days.has(d); d = addDays(d, -1)) count++;
  for (let d = addDays(day, 1); days.has(d); d = addDays(d, 1)) count++;
  return count;
}

/** The Sundays of the month of the day. */
export function sundaysOfMonth(day: string): string[] {
  const month = day.slice(0, 7);
  const sundays: string[] = [];
  let sunday = addDays(`${month}-01`, 6 - weekdayIndex(`${month}-01`));
  for (; sunday.startsWith(month); sunday = addDays(sunday, 7)) sundays.push(sunday);
  return sundays;
}

const freeSundays = (days: ReadonlySet<string>, day: string) => sundaysOfMonth(day).filter((sunday) => !days.has(sunday)).length;

/**
 * The hard limits one more shift would break for a person, given all their
 * other shifts around it. The averages of the frame are not here: the
 * roster maker never plans above the hours of the frame.
 */
export function blockersOf(candidate: WorkShift, others: readonly WorkShift[], settings: LabourSettings, partTime: boolean): LabourRule[] {
  const found = new Set<LabourRule>();
  const length = lengthOf(candidate);
  if (length < LABOUR.minDailyMinutes && !partTime) found.add("DAILY_MIN");
  if (length > LABOUR.maxDailyMinutes) found.add("DAILY_MAX");

  const sorted = [...others, candidate].sort(byStart);
  const at = sorted.indexOf(candidate);
  // Its own rests, and the ones next to them, for the rule of two rests in a row.
  const near = sorted.slice(Math.max(0, at - 2), at + 3);
  const without = near.filter((shift) => shift !== candidate);
  const before = new Set(shortRests(without, settings.dailyRestMinutes));
  if (shortRests(near, settings.dailyRestMinutes).some((day) => !before.has(day))) found.add("DAILY_REST");

  const days = new Set(others.map((shift) => shift.day));
  if (!days.has(candidate.day)) {
    if (runAround(days, candidate.day) > LABOUR.maxConsecutiveDays) found.add("CONSECUTIVE");
    if (weekdayIndex(candidate.day) === 6 && freeSundays(days, candidate.day) - 1 < LABOUR.minFreeSundays) found.add("SUNDAY");
  }
  return LABOUR_RULES.filter((rule) => found.has(rule));
}

export interface LabourProblem {
  rule: LabourRule;
  /** The day it shows on; the first day of the frame for an average. */
  day: string;
}

/** Everything a person's roster of a frame breaks, by day. Shifts before the frame count for the rests and the run of days. */
export function checkRoster({
  shifts,
  first,
  last,
  settings,
  partTime,
  leaveDays = new Set(),
}: {
  shifts: readonly WorkShift[];
  /** The first and the last day of the frame: whole months. */
  first: string;
  last: string;
  settings: LabourSettings;
  partTime: boolean;
  leaveDays?: ReadonlySet<string>;
}): LabourProblem[] {
  const inFrame = (day: string) => day >= first && day <= last;
  const sorted = [...shifts].sort(byStart);
  const own = sorted.filter((shift) => inFrame(shift.day));
  const days = new Set(sorted.map((shift) => shift.day));
  const problems: LabourProblem[] = [];

  for (const shift of own) {
    const length = lengthOf(shift);
    if (length < LABOUR.minDailyMinutes && !partTime) problems.push({ rule: "DAILY_MIN", day: shift.day });
    if (length > LABOUR.maxDailyMinutes) problems.push({ rule: "DAILY_MAX", day: shift.day });
  }
  for (const day of shortRests(sorted, settings.dailyRestMinutes)) if (inFrame(day)) problems.push({ rule: "DAILY_REST", day });
  let run = 0;
  const frameDays: string[] = [];
  for (let day = addDays(first, -LABOUR.maxConsecutiveDays); day <= last; day = addDays(day, 1)) {
    run = days.has(day) ? run + 1 : 0;
    if (!inFrame(day)) continue;
    frameDays.push(day);
    if (run > LABOUR.maxConsecutiveDays) problems.push({ rule: "CONSECUTIVE", day });
  }
  for (const month of new Set(frameDays.map((day) => day.slice(0, 7)))) {
    if (freeSundays(days, `${month}-01`) < LABOUR.minFreeSundays) problems.push({ rule: "SUNDAY", day: sundaysOfMonth(`${month}-01`).at(-1)! });
  }

  const weeks = frameDays.length / 7;
  const work = own.reduce((sum, shift) => sum + workMinutesOf(shift, settings), 0);
  if (work > LABOUR.maxWeeklyMinutes * weeks) problems.push({ rule: "WEEKLY_AVERAGE", day: first });
  // A day of leave is not a rest day.
  const rest = frameDays.filter((day) => !days.has(day) && !leaveDays.has(day)).length;
  const restNeeded = Math.floor(LABOUR.weeklyRestDays * weeks);
  // Leave takes the place of the workdays, and with whole weeks of it of the rest days too.
  const leave = frameDays.filter((day) => !days.has(day) && leaveDays.has(day)).length;
  if (rest < restNeeded - Math.ceil((LABOUR.weeklyRestDays * leave) / 7)) problems.push({ rule: "REST_DAYS", day: first });

  return problems.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : LABOUR_RULES.indexOf(a.rule) - LABOUR_RULES.indexOf(b.rule)));
}

/** The daily working time of a person: 8 hours, in proportion to the weekly hours. */
export function dailyMinutes(weeklyHours: number): number {
  return (LABOUR.fullDayMinutes * weeklyHours) / LABOUR.fullWeekHours;
}

/** The working time of a frame: its workdays in the general working order × the daily working time. */
export function frameMinutes(first: string, last: string, weeklyHours: number, calendar: CalendarDays): number {
  return generalWorkdays(first, last, calendar) * dailyMinutes(weeklyHours);
}

/**
 * What the leave counts in the frame (docs/tervek/beosztas-keszito.md,
 * "Szabadság"): each of its days that is a workday in the general working
 * order, with the daily working time.
 */
export function leaveMinutes(leaveDays: Iterable<string>, first: string, last: string, weeklyHours: number, calendar: CalendarDays): number {
  let days = 0;
  for (const day of leaveDays) if (day >= first && day <= last && isGeneralWorkday(day, calendar)) days++;
  return days * dailyMinutes(weeklyHours);
}

/** The first and the last day of the frame a month is in; the frames start in January. */
export function frameOf(month: string, frameMonths: number): { first: string; last: string } {
  const [year, number] = month.split("-").map(Number);
  const start = Math.floor((number - 1) / frameMonths) * frameMonths + 1;
  const end = Math.min(start + frameMonths - 1, 12);
  const next = end === 12 ? `${year + 1}-01-01` : `${year}-${String(end + 1).padStart(2, "0")}-01`;
  return { first: `${year}-${String(start).padStart(2, "0")}-01`, last: addDays(next, -1) };
}

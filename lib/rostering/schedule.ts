import { addMonths } from "@/lib/qualifications";
import { addDays, toLocalDate } from "@/lib/time";
import { atMinutes } from "./daypart";
import { LABOUR } from "./limits";

// The monthly run (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése"):
// the next month's draft on the 1st and its publication on the 10th, at 03:00
// local time (placeholders). What was missed while the app did not run is made
// up for at the next look. Pure functions.

export const MONTHLY_RUN = { draftDay: 1, publishDay: 10, minutes: 3 * 60 };

/** "YYYY-MM" of a day. */
export const monthOf = (day: string) => day.slice(0, 7);

export function monthRange(month: string): { first: string; last: string } {
  const first = `${month}-01`;
  return { first, last: addDays(addMonths(first, 1), -1) };
}

/** When the month's draft and publication fall due, in the month before it. */
export function dueTimes(month: string): { draft: Date; publish: Date } {
  const before = monthOf(addMonths(`${month}-01`, -1));
  const at = (day: number) => atMinutes(`${before}-${String(day).padStart(2, "0")}`, MONTHLY_RUN.minutes);
  return { draft: at(MONTHLY_RUN.draftDay), publish: at(MONTHLY_RUN.publishDay) };
}

export interface MonthState {
  /** By the monthly run. */
  drafted: boolean;
  /** By anyone, "Futtatás most" too. */
  made: boolean;
  published: boolean;
}

export interface DueStep {
  month: string;
  step: "DRAFT" | "PUBLISH";
}

/**
 * What the monthly run has to do now, in order: whatever fell due since it was
 * switched on and has not been done, for the months that have not begun.
 */
export function dueSteps(now: Date, enabledAt: Date, states: ReadonlyMap<string, MonthState>): DueStep[] {
  const month = monthOf(addMonths(`${monthOf(toLocalDate(now))}-01`, 1));
  const state = states.get(month);
  const due = dueTimes(month);
  const falls = (at: Date) => at.getTime() <= now.getTime() && at.getTime() >= enabledAt.getTime();
  const steps: DueStep[] = [];
  if (state?.published) return steps;
  const publish = falls(due.publish);
  // A month nobody made would be published empty, so it is made first.
  if ((falls(due.draft) && !state?.drafted) || (publish && !state?.made)) steps.push({ month, step: "DRAFT" });
  if (publish) steps.push({ month, step: "PUBLISH" });
  return steps;
}

/** The next automatic step after now, for the page. */
export function nextStep(now: Date, states: ReadonlyMap<string, MonthState>): DueStep & { at: Date } {
  let month = monthOf(addMonths(`${monthOf(toLocalDate(now))}-01`, 1));
  for (;;) {
    const { draft, publish } = dueTimes(month);
    const published = states.get(month)?.published;
    if (!published && draft > now) return { month, step: "DRAFT", at: draft };
    if (!published && publish > now) return { month, step: "PUBLISH", at: publish };
    month = monthOf(addMonths(`${month}-01`, 1));
  }
}

const HOUR_MS = 3_600_000;

/**
 * Whether a change of the shift comes closer than the law lets the told roster
 * change (Mt. 97. § (5)). A shift that has begun is only put right afterwards.
 */
export function changeTooLate(start: Date, now: Date): boolean {
  const ahead = start.getTime() - now.getTime();
  return ahead > 0 && ahead < LABOUR.changeAheadHours * HOUR_MS;
}

/** Whether a roster told now comes too late for the day (Mt. 97. § (4)). */
export function publishTooLate(day: string, now: Date): boolean {
  return atMinutes(day, 0).getTime() - now.getTime() < LABOUR.publishAheadHours * HOUR_MS;
}

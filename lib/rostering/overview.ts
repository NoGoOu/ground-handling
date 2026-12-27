import { isRhythmDay, type Rhythm } from "./assign";
import { daypartOf } from "./daypart";
import type { CalendarDays } from "./holidays";
import { checkRoster, frameMinutes, leaveMinutes, workMinutesOf, type LabourProblem, type LabourSettings, type WorkShift } from "./labour";
import type { Daypart } from "./settings";

// The row of a person in the monthly overview
// (docs/tervek/beosztas-keszito.md, "Felület"). Pure.

export interface OverviewPerson {
  partTime: boolean;
  weeklyHours: number;
  rhythm: Rhythm;
  preference: Daypart | null;
  leaveDays: ReadonlySet<string>;
}

export interface PersonSummary {
  /** Of the frame up to the end of the month, less the leave. */
  targetMinutes: number;
  plannedMinutes: number;
  /** The shifts of the month in the preferred part of the day; null without a preference. */
  preference: { met: number; of: number } | null;
  /** The working days of the month outside the rhythm. */
  offRhythm: string[];
  problems: LabourProblem[];
}

export function summarize(
  person: OverviewPerson,
  shifts: readonly (WorkShift & { training: boolean })[],
  period: { frameFirst: string; first: string; last: string },
  settings: LabourSettings,
  calendar: CalendarDays,
): PersonSummary {
  const { frameFirst, first, last } = period;
  const inFrame = shifts.filter((s) => s.day >= frameFirst && s.day <= last);
  const inMonth = inFrame.filter((s) => s.day >= first);
  const flying = inMonth.filter((s) => !s.training);
  return {
    targetMinutes: frameMinutes(frameFirst, last, person.weeklyHours, calendar) - leaveMinutes(person.leaveDays, frameFirst, last, person.weeklyHours, calendar),
    plannedMinutes: inFrame.reduce((sum, s) => sum + workMinutesOf(s, settings), 0),
    preference: person.preference && { met: flying.filter((s) => daypartOf(s.start) === person.preference).length, of: flying.length },
    offRhythm: [...new Set(inMonth.map((s) => s.day))].filter((day) => !isRhythmDay(person.rhythm, day)).sort(),
    problems: checkRoster({ shifts, first: frameFirst, last, settings, partTime: person.partTime, leaveDays: person.leaveDays }).filter(
      (p) => p.day >= first || p.day === frameFirst,
    ),
  };
}

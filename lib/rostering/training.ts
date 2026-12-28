import { daysBetween } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import { isRhythmDay, type RosterPerson } from "./assign";
import { shiftAt } from "./daypart";
import { isGeneralWorkday, type CalendarDays } from "./holidays";
import { blockersOf, workMinutesOf, type LabourSettings, type WorkShift } from "./labour";

// The TRN days (docs/spec/beosztas-keszito.md, "TRN nap a lejáró
// jogosításhoz"): before a qualification runs out, a day of training in the
// roster. Pure functions; the values are placeholders.

export const TRAINING_DAY = {
  /** At least this many days before the end of validity. */
  daysBefore: 7,
  /** Qualifications that end within this many days of the first one share its day. */
  groupDays: 30,
  /** At most this many people are at training on a day. */
  maxPeople: 6,
  /** 09:00–17:00. */
  start: 9 * 60,
  end: 17 * 60,
};

/** A qualification a person holds or held, with the training that renews it. */
export interface Renewal {
  qualificationId: string;
  trainingId: string;
  validUntil: string;
  /** The days a training of it is already in the roster. */
  planned: readonly string[];
}

export interface TrainingDay {
  personId: string;
  shift: WorkShift;
  trainingIds: string[];
  /** What it renews. */
  qualificationIds: string[];
  /** The rhythm would have the day free. */
  offRhythm: boolean;
}

/** A renewal with no day found in the period. */
export interface UnplacedTraining {
  personId: string;
  trainingIds: string[];
  validUntil: string;
}

export interface TrainingPeriod {
  first: string;
  last: string;
  /** The days the roster maker may write. */
  open: ReadonlySet<string>;
}

/**
 * The renewals due in the period, in groups for one day each. Due is what
 * could not wait for the next period: its last good day is in this one, or has
 * passed. What has expired counts from the first day of the period.
 */
export function trainingGroups(renewals: readonly Renewal[], period: TrainingPeriod, warningDays: number): Renewal[][] {
  const counted = (r: Renewal) => (r.validUntil < period.first ? period.first : r.validUntil);
  const waiting = renewals
    .filter((r) => !r.planned.some((day) => day >= addDays(counted(r), -Math.max(warningDays, TRAINING_DAY.groupDays))))
    .sort((a, b) => (counted(a) < counted(b) ? -1 : counted(a) > counted(b) ? 1 : a.qualificationId < b.qualificationId ? -1 : 1));
  const groups: Renewal[][] = [];
  for (let rest = waiting; rest.length > 0; ) {
    const [head] = rest;
    if (counted(head) > addDays(period.last, TRAINING_DAY.daysBefore)) break;
    const together = rest.filter((r) => daysBetween(counted(head), counted(r)) <= TRAINING_DAY.groupDays);
    groups.push(together);
    rest = rest.filter((r) => !together.includes(r));
  }
  return groups;
}

/** The days in the order to try them. */
function daysToTry(
  group: readonly Renewal[],
  person: RosterPerson,
  period: TrainingPeriod,
  warningDays: number,
  demand: (day: string) => number,
): string[] {
  const { validUntil } = group[0];
  const days = [...period.open].filter((day) => day >= period.first && day <= period.last).sort();
  const lastGood = addDays(validUntil, -TRAINING_DAY.daysBefore);
  const good = days.filter((day) => day <= lastGood && day >= addDays(validUntil, -warningDays));
  const order = new Map(good.map((day) => [day, [isRhythmDay(person.rhythm, day) ? 0 : 1, demand(day)] as const]));
  good.sort((a, b) => order.get(a)![0] - order.get(b)![0] || order.get(a)![1] - order.get(b)![1] || (a < b ? -1 : 1));
  // Expired, or too late for a good day: as soon as possible.
  return [...good, ...days.filter((day) => day > lastGood)];
}

/**
 * The TRN days of everyone, on general workdays only; what expired, or expires,
 * the earliest comes first. A day is the busier the more are already at
 * training on it, and it is full at `TRAINING_DAY.maxPeople`, with the days
 * already in the roster.
 */
export function trainingDays(input: {
  people: readonly RosterPerson[];
  renewalsOf: (personId: string) => readonly Renewal[];
  period: TrainingPeriod;
  /** "Hamarosan lejár" (docs/spec/kepzes.md): the day is not earlier than this before the end. */
  warningDays: number;
  /** About how many people the flights of the day need. */
  demand: (day: string) => number;
  calendar: CalendarDays;
  settings: LabourSettings;
}): { days: TrainingDay[]; unplaced: UnplacedTraining[] } {
  const { warningDays, settings } = input;
  const period = { ...input.period, open: new Set([...input.period.open].filter((day) => isGeneralWorkday(day, input.calendar))) };
  const days: TrainingDay[] = [];
  const unplaced: UnplacedTraining[] = [];
  const away = new Map<string, number>();
  const goesAway = (day: string) => away.set(day, (away.get(day) ?? 0) + 1);
  for (const person of input.people) for (const day of person.trainingDays) goesAway(day);
  const demand = (day: string) => input.demand(day) + (away.get(day) ?? 0);
  const plans = input.people.map((person) => {
    const shifts = [...person.committed];
    const inPeriod = shifts.filter((s) => s.day >= period.first && s.day <= period.last);
    return { person, shifts, minutes: inPeriod.reduce((sum, s) => sum + workMinutesOf(s, settings), 0) };
  });
  const due = plans
    .flatMap((plan) =>
      trainingGroups(input.renewalsOf(plan.person.id), period, warningDays).map((group) => ({
        plan,
        group,
        validUntil: group.map((r) => r.validUntil).reduce((a, b) => (b < a ? b : a)),
      })),
    )
    .sort((a, b) => (a.validUntil !== b.validUntil ? (a.validUntil < b.validUntil ? -1 : 1) : a.plan.person.id < b.plan.person.id ? -1 : 1));
  for (const { plan, group, validUntil } of due) {
    const { person, shifts } = plan;
    const trainingIds = [...new Set(group.map((r) => r.trainingId))].sort();
    const found = daysToTry(group, person, period, warningDays, demand)
      .map((day) => shiftAt(day, TRAINING_DAY.start, TRAINING_DAY.end))
      .find(
        (shift) =>
          (away.get(shift.day) ?? 0) < TRAINING_DAY.maxPeople &&
          !person.leaveDays.has(shift.day) &&
          !shifts.some((s) => s.day === shift.day) &&
          plan.minutes + workMinutesOf(shift, settings) <= person.targetMinutes &&
          blockersOf(shift, shifts, settings, person.partTime).length === 0,
      );
    if (!found) {
      unplaced.push({ personId: person.id, trainingIds, validUntil });
      continue;
    }
    shifts.push(found);
    plan.minutes += workMinutesOf(found, settings);
    goesAway(found.day);
    days.push({ personId: person.id, shift: found, trainingIds, qualificationIds: group.map((r) => r.qualificationId).sort(), offRhythm: !isRhythmDay(person.rhythm, found.day) });
  }
  return { days, unplaced };
}

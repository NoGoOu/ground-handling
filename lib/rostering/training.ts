import { daysBetween } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import { isRhythmDay, type RosterPerson } from "./assign";
import { shiftAt } from "./daypart";
import { blockersOf, workMinutesOf, type LabourSettings, type WorkShift } from "./labour";

// The TRN days (docs/tervek/beosztas-keszito.md, "TRN nap a lejáró
// jogosításhoz"): before a qualification runs out, a day of training in the
// roster. Pure functions; the values are placeholders.

export const TRAINING_DAY = {
  /** At least this many days before the end of validity. */
  daysBefore: 7,
  /** Qualifications that end within this many days of the first one share its day. */
  groupDays: 30,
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

/** The TRN days of everyone; people in the order of their id, a day the busier the more are already at training on it. */
export function trainingDays(input: {
  people: readonly RosterPerson[];
  renewalsOf: (personId: string) => readonly Renewal[];
  period: TrainingPeriod;
  /** "Hamarosan lejár" (docs/spec/kepzes.md): the day is not earlier than this before the end. */
  warningDays: number;
  /** About how many people the flights of the day need. */
  demand: (day: string) => number;
  settings: LabourSettings;
}): { days: TrainingDay[]; unplaced: UnplacedTraining[] } {
  const { period, warningDays, settings } = input;
  const days: TrainingDay[] = [];
  const unplaced: UnplacedTraining[] = [];
  const away = new Map<string, number>();
  const demand = (day: string) => input.demand(day) + (away.get(day) ?? 0);
  for (const person of [...input.people].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const shifts = [...person.committed];
    let minutes = shifts.filter((s) => s.day >= period.first && s.day <= period.last).reduce((sum, s) => sum + workMinutesOf(s, settings), 0);
    for (const group of trainingGroups(input.renewalsOf(person.id), period, warningDays)) {
      const trainingIds = [...new Set(group.map((r) => r.trainingId))].sort();
      const found = daysToTry(group, person, period, warningDays, demand)
        .map((day) => shiftAt(day, TRAINING_DAY.start, TRAINING_DAY.end))
        .find(
          (shift) =>
            !person.leaveDays.has(shift.day) &&
            !shifts.some((s) => s.day === shift.day) &&
            minutes + workMinutesOf(shift, settings) <= person.targetMinutes &&
            blockersOf(shift, shifts, settings, person.partTime).length === 0,
        );
      if (!found) {
        unplaced.push({ personId: person.id, trainingIds, validUntil: group[0].validUntil });
        continue;
      }
      shifts.push(found);
      minutes += workMinutesOf(found, settings);
      away.set(found.day, (away.get(found.day) ?? 0) + 1);
      days.push({ personId: person.id, shift: found, trainingIds, qualificationIds: group.map((r) => r.qualificationId).sort(), offRhythm: !isRhythmDay(person.rhythm, found.day) });
    }
  }
  return { days, unplaced };
}

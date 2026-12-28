import type { PlanWindow } from "@/lib/planning/input";
import { busyMinutes } from "@/lib/planning/position";
import type { PlanningSettings } from "@/lib/planning/settings";
import { addDays } from "@/lib/time";
import { fixedShifts, nameSteps, type NamedSlot, type RosterPerson, type SkippedFixed } from "./assign";
import type { CalendarDays } from "./holidays";
import type { LabourSettings } from "./labour";
import { LABOUR } from "./limits";
import type { RosterSettings } from "./settings";
import { slotSteps, type FixedShift } from "./slots";
import { finish, type Steps } from "./steps";
import { trainingDays, type Renewal, type TrainingDay, type UnplacedTraining } from "./training";

// The roster of a month (docs/spec/beosztas-keszito.md, "A beosztás
// elkészítése"): the TRN days first, then the fixed workers, then the places
// and the names. Pure and deterministic; the data layer loads and saves.

export interface RosterInput {
  first: string;
  last: string;
  /** The days the roster maker may write: not published, not planned by hand. */
  open: ReadonlySet<string>;
  people: readonly RosterPerson[];
  renewalsOf: (personId: string) => readonly Renewal[];
  /** From the day before the first to the day after the last. */
  windows: ReadonlyMap<string, readonly PlanWindow[]>;
  minimums: RosterSettings["minimums"];
  labour: LabourSettings;
  planning: PlanningSettings;
  warningDays: number;
  /** The exceptions of the general working order. */
  calendar: CalendarDays;
}

export interface Roster {
  slots: NamedSlot[];
  training: TrainingDay[];
  unplaced: UnplacedTraining[];
  skipped: SkippedFixed[];
}

/** A person at work half of the shift: a rough count of the people the windows need. */
const MINUTES_PER_PERSON = LABOUR.fullDayMinutes / 2;

export const makeRoster = (input: RosterInput): Roster => finish(rosterSteps(input));

/** The same in steps of a day: the caller may let others run between them. */
export function* rosterSteps(input: RosterInput): Steps<Roster> {
  const { first, last, open, labour } = input;
  const demand = new Map([...input.windows].map(([day, windows]) => [day, windows.reduce((sum, w) => sum + busyMinutes([w]), 0) / MINUTES_PER_PERSON]));
  const training = trainingDays({
    people: input.people,
    renewalsOf: input.renewalsOf,
    period: { first, last, open },
    warningDays: input.warningDays,
    demand: (day) => demand.get(day) ?? 0,
    calendar: input.calendar,
    settings: labour,
  });
  const people = input.people.map((person) => {
    const own = training.days.filter((t) => t.personId === person.id);
    if (own.length === 0) return person;
    return {
      ...person,
      committed: [...person.committed, ...own.map((t) => t.shift)],
      trainingDays: new Set([...person.trainingDays, ...own.map((t) => t.shift.day)]),
      // The training is there to renew them: from the next day they count as held.
      qualificationsOn: (day: string) =>
        new Set([...person.qualificationsOn(day), ...own.filter((t) => t.shift.day < day).flatMap((t) => t.qualificationIds)]),
    };
  });

  const fixed = new Map<string, FixedShift[]>();
  const skipped: SkippedFixed[] = [];
  for (const person of people.filter((p) => p.rhythm.kind === "FIXED")) {
    const own = fixedShifts(person, { first, last, open }, labour);
    skipped.push(...own.skipped);
    for (const { day, start, end } of own.shifts) {
      fixed.set(day, [...(fixed.get(day) ?? []), { personId: person.id, start, end, qualifications: person.qualificationsOn(day) }]);
    }
  }

  const rotating = people.filter((p) => p.rhythm.kind === "THREE_TWO");
  const slots = yield* slotSteps({
    first,
    last,
    windows: input.windows,
    fixed,
    staffing: (day) => ({
      agents: rotating.filter((p) => !p.leaveDays.has(day) && !p.trainingDays.has(day)).map((p) => p.qualificationsOn(day)),
    }),
    minimums: input.minimums,
    settings: input.planning,
  });
  for (let day = first; day <= last; day = addDays(day, 1)) if (!open.has(day)) slots.delete(day);
  const named = yield* nameSteps({ first, last, slots, people, settings: labour });
  return { slots: named, training: training.days, unplaced: training.unplaced, skipped };
}


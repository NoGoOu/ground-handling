import { covers } from "@/lib/planning/staffing";
import { daysBetween } from "@/lib/qualifications";
import { addDays, weekdayIndex } from "@/lib/time";
import { shiftAt } from "./daypart";
import { blockersOf, LABOUR_RULES, lengthOf, workMinutesOf, type LabourRule, type LabourSettings, type WorkShift } from "./labour";
import { LABOUR } from "./limits";
import { cheapestMatching } from "./matching";
import type { Slot } from "./slots";
import type { Daypart } from "./settings";
import { finish, type Steps } from "./steps";

// The names of the places (docs/tervek/beosztas-keszito.md, "A beosztás
// elkészítése"): day by day a weighted matching of people and places. The hard
// limits forbid a pair; the rest is a cost, in the order of the plan: the 3-2
// rhythm, the hours of the frame, the preferred part of the day; then the
// rotation of the busy and the quiet places. Pure and deterministic.

export interface FixedDay {
  /** 1 is Monday. */
  weekday: number;
  /** Minutes from midnight; an end not after the start is on the next day. */
  start: number;
  end: number;
}

export type Rhythm = { kind: "THREE_TWO"; cycleStart: string } | { kind: "FIXED"; days: readonly FixedDay[] };

export interface RosterPerson {
  id: string;
  partTime: boolean;
  rhythm: Rhythm;
  preference: Daypart | null;
  /** Days of approved leave. */
  leaveDays: ReadonlySet<string>;
  /** Shifts that are there already and stay: earlier days, published or hand-planned days, TRN days. */
  committed: readonly WorkShift[];
  /** The days of `committed` that are training. */
  trainingDays: ReadonlySet<string>;
  /** The most working minutes of the period, the committed shifts included, the leave already taken off. */
  targetMinutes: number;
  qualificationsOn: (day: string) => ReadonlySet<string>;
}

/** Why a person cannot take a place. */
export type Blocker = LabourRule | "WORKS" | "LEAVE" | "TRAINING" | "FIXED_RHYTHM" | "QUALIFICATION" | "HOURS";
export const BLOCKERS: readonly Blocker[] = ["QUALIFICATION", "LEAVE", "TRAINING", "FIXED_RHYTHM", "WORKS", ...LABOUR_RULES, "HOURS"];

export interface NamedSlot extends Slot {
  /** Null: nobody could take it. */
  userId: string | null;
  /** The person works on a rest day of the rhythm. */
  offRhythm: boolean;
  /** Without a name: how many people each reason kept away. */
  reasons: Partial<Record<Blocker, number>>;
}

/** A fixed worker's own day left out, with the reason. */
export interface SkippedFixed {
  personId: string;
  day: string;
  reason: "HOURS" | LabourRule;
}

/** The weights of the soft terms (placeholders), each well below the one before. */
const WEIGHTS = {
  /** An empty place costs more than anything, one of the fewest people even more. */
  empty: 1_000_000,
  emptyMinimum: 3_000_000,
  offRhythm: 5_000,
  /** Times the hours behind or ahead, squared; at most this much either way. */
  hoursLimit: 2_000,
  otherDaypart: 150,
  noPreference: 75,
  rotation: 400,
};

/** Whether the rhythm makes the day a workday. */
export function isRhythmDay(rhythm: Rhythm, day: string): boolean {
  if (rhythm.kind === "FIXED") return rhythm.days.some((d) => d.weekday === weekdayIndex(day) + 1);
  return ((daysBetween(rhythm.cycleStart, day) % 5) + 5) % 5 < 3;
}

export const fixedShiftOn = (rhythm: Rhythm, day: string) => {
  if (rhythm.kind !== "FIXED") return null;
  const own = rhythm.days.find((d) => d.weekday === weekdayIndex(day) + 1);
  return own ? shiftAt(day, own.start, own.end) : null;
};

const daysFrom = (first: string, last: string) => {
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
};

/** The most workdays the two rest days a week leave in the period; leave takes its share of them. */
function mostWorkdays(days: readonly string[], leaveDays: ReadonlySet<string>): number {
  const free = days.filter((day) => !leaveDays.has(day)).length;
  return free - Math.floor((LABOUR.weeklyRestDays * free) / 7);
}

/**
 * The shifts of the fixed workers in the period
 * (docs/tervek/beosztas-keszito.md, "A dolgozó beállításai"): their own days
 * but the leave and the days that are taken, until the hours run out, so the
 * days left out are at the end.
 */
export function fixedShifts(
  person: RosterPerson,
  period: { first: string; last: string; open: ReadonlySet<string> },
  settings: LabourSettings,
): { shifts: WorkShift[]; skipped: SkippedFixed[] } {
  const inPeriod = person.committed.filter((s) => s.day >= period.first && s.day <= period.last);
  let minutes = inPeriod.reduce((sum, s) => sum + workMinutesOf(s, settings), 0);
  const all: WorkShift[] = [...person.committed];
  const shifts: WorkShift[] = [];
  const skipped: SkippedFixed[] = [];
  for (const day of daysFrom(period.first, period.last)) {
    const shift = fixedShiftOn(person.rhythm, day);
    if (!shift || !period.open.has(day) || person.leaveDays.has(day) || person.committed.some((s) => s.day === day)) continue;
    const work = workMinutesOf(shift, settings);
    const blockers = blockersOf(shift, all, settings, person.partTime);
    const reason = minutes + work > person.targetMinutes ? "HOURS" : blockers[0];
    if (reason) {
      skipped.push({ personId: person.id, day, reason });
      continue;
    }
    minutes += work;
    all.push(shift);
    shifts.push(shift);
  }
  return { shifts, skipped };
}

interface State {
  person: RosterPerson;
  shifts: WorkShift[];
  worked: Set<string>;
  /** Working minutes in the period, the later committed ones included. */
  minutes: number;
  /** Rhythm days that can still carry hours, for the pace. */
  paceDays: string[];
  mostDays: number;
  busy: number;
  length: number;
}

/** What keeps the person from the place; null when nothing does. */
function blockerOf(state: State, slot: Slot, settings: LabourSettings): Blocker | null {
  const { person } = state;
  if (person.rhythm.kind === "FIXED") return "FIXED_RHYTHM";
  if (!covers(person.qualificationsOn(slot.day), slot.requires)) return "QUALIFICATION";
  if (person.leaveDays.has(slot.day)) return "LEAVE";
  if (person.trainingDays.has(slot.day)) return "TRAINING";
  if (state.worked.has(slot.day)) return "WORKS";
  const labour = blockersOf(slot, state.shifts, settings, person.partTime)[0];
  if (labour) return labour;
  if (state.minutes + workMinutesOf(slot, settings) > person.targetMinutes) return "HOURS";
  return state.worked.size + 1 > state.mostDays ? "REST_DAYS" : null;
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** The soft cost of the pair. */
function costOf(state: State, slot: Slot, averageLoad: number, share: number, settings: LabourSettings): number {
  const { person } = state;
  let cost = isRhythmDay(person.rhythm, slot.day) ? 0 : WEIGHTS.offRhythm;
  // Behind the pace a long shift is cheap, ahead of it dear.
  const soFar = state.shifts.filter((s) => s.day <= slot.day && state.worked.has(s.day)).reduce((sum, s) => sum + workMinutesOf(s, settings), 0) / 60;
  const passed = state.paceDays.filter((day) => day <= slot.day).length;
  const pace = state.paceDays.length === 0 ? 0 : ((person.targetMinutes * share) / 60) * (passed / state.paceDays.length);
  const hours = workMinutesOf(slot, settings) / 60;
  cost += clamp((soFar + hours - pace) ** 2 - (soFar - pace) ** 2, WEIGHTS.hoursLimit);
  if (person.preference === null) cost += WEIGHTS.noPreference;
  else if (person.preference !== slot.daypart) cost += WEIGHTS.otherDaypart;
  // Who had the busy places so far gets a quiet one.
  const own = state.length === 0 ? averageLoad : state.busy / state.length;
  cost += WEIGHTS.rotation * (own - averageLoad) * (slot.busyMinutes / lengthOf(slot) - averageLoad);
  return cost;
}

export interface NamesInput {
  first: string;
  last: string;
  /** The places by day, only of the days open to the roster maker; the fixed workers' own ones have their person. */
  slots: ReadonlyMap<string, readonly Slot[]>;
  people: readonly RosterPerson[];
  settings: LabourSettings;
}

/** Names for every place of the period, day by day in order. */
export const assignNames = (input: NamesInput): NamedSlot[] => finish(nameSteps(input));

/** The same in steps, one for each day: the caller may let others run between them. */
export function* nameSteps({ first, last, slots, people, settings }: NamesInput): Steps<NamedSlot[]> {
  const days = daysFrom(first, last);
  const states = new Map<string, State>();
  for (const person of [...people].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const inPeriod = person.committed.filter((s) => s.day >= first && s.day <= last);
    states.set(person.id, {
      person,
      shifts: [...person.committed],
      worked: new Set(inPeriod.map((s) => s.day)),
      minutes: inPeriod.reduce((sum, s) => sum + workMinutesOf(s, settings), 0),
      paceDays: days.filter((day) => isRhythmDay(person.rhythm, day) && !person.leaveDays.has(day)),
      mostDays: mostWorkdays(days, person.leaveDays),
      busy: 0,
      length: 0,
    });
  }
  const take = (state: State, slot: Slot) => {
    state.shifts.push({ day: slot.day, start: slot.start, end: slot.end });
    state.worked.add(slot.day);
    state.minutes += workMinutesOf(slot, settings);
    state.busy += slot.busyMinutes;
    state.length += lengthOf(slot);
  };

  // The fixed workers' own days are known from the start.
  for (const list of slots.values()) for (const slot of list) if (slot.personId) take(states.get(slot.personId)!, slot);

  // When the places have less work than the people's hours, everyone's pace is
  // that much slower, so the missing hours are shared in proportion.
  const rotating = [...states.values()].filter((state) => state.person.rhythm.kind !== "FIXED");
  const wanted = rotating.reduce((sum, state) => sum + Math.max(0, state.person.targetMinutes), 0);
  const had = rotating.reduce((sum, state) => sum + state.minutes, 0);
  const offered = [...slots.values()].flat().reduce((sum, slot) => sum + (slot.personId ? 0 : workMinutesOf(slot, settings)), 0);
  const share = wanted === 0 ? 1 : Math.min(1, (had + offered) / wanted);

  const result: NamedSlot[] = [];
  for (const day of days) {
    yield;
    const list = slots.get(day) ?? [];
    const open = list.filter((slot) => !slot.personId);
    const candidates = [...states.values()];
    const length = list.reduce((sum, slot) => sum + lengthOf(slot), 0);
    const averageLoad = length === 0 ? 0 : list.reduce((sum, slot) => sum + slot.busyMinutes, 0) / length;
    const blockers = open.map((slot) => candidates.map((state) => blockerOf(state, slot, settings)));
    const costs = open.map((slot, i) => {
      // The dearer empty place of the fewest people: every pair of it is that much cheaper.
      const bonus = slot.kind === "MINIMUM" ? WEIGHTS.empty - WEIGHTS.emptyMinimum : 0;
      return candidates.map((state, p) => (blockers[i][p] ? null : costOf(state, slot, averageLoad, share, settings) + bonus));
    });
    const matched = cheapestMatching(costs, WEIGHTS.empty);
    const named = new Map<Slot, NamedSlot>();
    open.forEach((slot, i) => {
      const column = matched[i];
      const state = column === null ? null : candidates[column];
      const reasons: NamedSlot["reasons"] = {};
      if (!state) for (const blocker of blockers[i]) reasons[blocker ?? "WORKS"] = (reasons[blocker ?? "WORKS"] ?? 0) + 1;
      named.set(slot, { ...slot, userId: state?.person.id ?? null, offRhythm: !!state && !isRhythmDay(state.person.rhythm, day), reasons });
    });
    open.forEach((slot, i) => {
      if (matched[i] !== null) take(candidates[matched[i]!], slot);
    });
    for (const slot of list) result.push(named.get(slot) ?? { ...slot, userId: slot.personId, offRhythm: false, reasons: {} });
  }
  return result;
}

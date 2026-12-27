import type { PlanWindow } from "@/lib/planning/input";
import { compareWindows } from "@/lib/planning/input";
import { minimalPositions } from "@/lib/planning/assign";
import { planDay, positionStats } from "@/lib/planning/balance";
import { breaksIn, busyMinutes, busyStretches, shiftOf, violations } from "@/lib/planning/position";
import type { PlanningSettings } from "@/lib/planning/settings";
import { covers, deficiency, positionRequirement, type Staffing } from "@/lib/planning/staffing";
import { addDays, toLocalDate, weekdayIndex } from "@/lib/time";
import type { TimeWindow } from "@/lib/turnaround";
import { daypartOf, defaultShift, moveDays } from "./daypart";
import { lengthOf } from "./labour";
import { DAYPARTS, type Daypart, type RosterSettings } from "./settings";
import { finish, type Steps } from "./steps";

// The places of a day before anyone is named (docs/tervek/beosztas-keszito.md,
// "A beosztás elkészítése"). Pure functions.
//
// 1. The fixed workers work their own times, whatever the flights; the night
//    has its fewest places. These shifts are there first, and take the windows
//    that fit in them: a fixed worker up to the average load of the day, the
//    night all it can, also after midnight.
// 2. The planner makes the positions of the rest (docs/spec/tervezo.md).
// 3. Where a part of the day is still short of its fewest people, an empty
//    place with the usual times is added.

export type SlotKind = "FIXED" | "MINIMUM" | "FLIGHTS";

export interface Slot {
  /** The local day the shift starts on. */
  day: string;
  /** From 1 in the day, by start. */
  number: number;
  kind: SlotKind;
  daypart: Daypart;
  start: Date;
  end: Date;
  windows: PlanWindow[];
  /** The qualifications its windows need. */
  requires: string[];
  busyMinutes: number;
  /** The fixed worker whose own time it is. */
  personId: string | null;
}

/** The shift of a fixed worker on a day. */
export interface FixedShift {
  personId: string;
  start: Date;
  end: Date;
  qualifications: ReadonlySet<string>;
}

export interface SlotInput {
  first: string;
  last: string;
  /** The windows of each day, from the day before the first to the day after the last. */
  windows: ReadonlyMap<string, readonly PlanWindow[]>;
  fixed: ReadonlyMap<string, readonly FixedShift[]>;
  /** The people the places can be given to, for the qualifications. */
  staffing: (day: string) => Staffing;
  minimums: RosterSettings["minimums"];
  settings: PlanningSettings;
}

interface Shell extends TimeWindow {
  kind: "FIXED" | "MINIMUM";
  personId: string | null;
  qualifications: ReadonlySet<string> | null;
  windows: PlanWindow[];
}

/** The free time of a shift of given times. */
function gapsIn(shift: TimeWindow, windows: readonly PlanWindow[]): TimeWindow[] {
  const gaps: TimeWindow[] = [];
  let at = shift.start;
  for (const busy of busyStretches(windows)) {
    if (busy.start.getTime() > at.getTime()) gaps.push({ start: at, end: busy.start });
    if (busy.end.getTime() > at.getTime()) at = busy.end;
  }
  if (shift.end.getTime() > at.getTime()) gaps.push({ start: at, end: shift.end });
  return gaps;
}

/** Whether the shell can take the windows: inside its times, by the planner's rules, with its break. */
function fitsShell(shell: TimeWindow, windows: readonly PlanWindow[], settings: PlanningSettings): boolean {
  if (windows.some((w) => w.start.getTime() < shell.start.getTime() || w.end.getTime() > shell.end.getTime())) return false;
  if (violations(windows, settings).some((v) => v !== "BREAK" && v !== "MAX_SHIFT")) return false;
  return lengthOf(shell) <= settings.breakAfterMinutes || breaksIn(shell, gapsIn(shell, windows), settings) !== null;
}

const load = (shell: Shell) => busyMinutes(shell.windows) / lengthOf(shell);

/** About the average load of the day's positions, when the planner makes all of them; before balancing, which hardly changes it. */
function averageLoad(windows: readonly PlanWindow[], settings: PlanningSettings): number {
  const stats = minimalPositions(windows, settings).map((p) => positionStats(p, settings));
  const work = stats.reduce((sum, s) => sum + s.shiftMinutes, 0);
  return work === 0 ? 0 : stats.reduce((sum, s) => sum + s.busyMinutes, 0) / work;
}

/** Gives each window to the least loaded shell that can take it; returns the windows taken. */
function fillShells(shells: Shell[], windows: readonly PlanWindow[], fixedLoad: number, staffing: Staffing, settings: PlanningSettings): Set<PlanWindow> {
  const taken = new Set<PlanWindow>();
  for (const window of [...windows].sort(compareWindows)) {
    const needs = window.requires ?? [];
    let best: Shell | null = null;
    for (const shell of shells) {
      if (shell.kind === "FIXED" && load(shell) >= fixedLoad) continue;
      if (shell.qualifications && !covers(shell.qualifications, needs)) continue;
      if (!fitsShell(shell, [...shell.windows, window], settings)) continue;
      if (!shell.qualifications) {
        // Someone must be able to do all of it, in every such shell at once.
        const open = shells.filter((s) => !s.qualifications);
        const now = deficiency(open.map((s) => positionRequirement(s.windows)), staffing);
        if (deficiency(open.map((s) => positionRequirement(s === shell ? [...s.windows, window] : s.windows)), staffing) > now) continue;
      }
      if (!best || load(shell) < load(best)) best = shell;
    }
    if (best) {
      best.windows.push(window);
      taken.add(window);
    }
  }
  return taken;
}

/** The places of every day of the period. Deterministic. */
export const buildSlots = (input: SlotInput): Map<string, Slot[]> => finish(slotSteps(input));

/** The same in steps, one for each day: the caller may let others run between them. */
export function* slotSteps(input: SlotInput): Steps<Map<string, Slot[]>> {
  const { settings } = input;
  const result = new Map<string, Slot[]>();
  // The night before the first day takes the early windows of that day.
  let taken = new Set<PlanWindow>();
  for (let day = addDays(input.first, -1); day <= input.last; day = addDays(day, 1)) {
    yield;
    const staffing = input.staffing(day);
    const own = (input.windows.get(day) ?? []).filter((w) => !taken.has(w));
    const missing = (daypart: Daypart, have: number) => {
      const people = input.minimums.find((m) => m.weekday === weekdayIndex(day) + 1 && m.daypart === daypart)?.people ?? 0;
      return Array.from({ length: Math.max(0, people - have) }, () => defaultShift(day, daypart));
    };
    const shells: Shell[] = (input.fixed.get(day) ?? []).map((shift) => ({ ...shift, kind: "FIXED", windows: [] }));
    const fixedNights = shells.filter((s) => daypartOf(s.start) === "NIGHT").length;
    for (const { start, end } of missing("NIGHT", fixedNights)) {
      shells.push({ kind: "MINIMUM", personId: null, qualifications: null, windows: [], start, end });
    }
    const fixedLoad = shells.some((s) => s.kind === "FIXED") ? averageLoad(own, settings) : 0;
    const following = shells.some((s) => toLocalDate(s.end) > day) ? (input.windows.get(addDays(day, 1)) ?? []) : [];
    taken = fillShells(shells, [...own, ...following], fixedLoad, staffing, settings);

    const slots: Omit<Slot, "number">[] = shells.map((shell) => ({
      day,
      kind: shell.kind,
      daypart: daypartOf(shell.start),
      start: shell.start,
      end: shell.end,
      windows: shell.windows,
      requires: positionRequirement(shell.windows),
      busyMinutes: busyMinutes(shell.windows),
      personId: shell.personId,
    }));
    for (const windows of planDay(own.filter((w) => !taken.has(w)), settings, staffing)) {
      const shift = shiftOf(windows, settings)!;
      slots.push({
        day,
        kind: "FLIGHTS",
        daypart: daypartOf(shift.start),
        start: shift.start,
        end: shift.end,
        windows,
        requires: positionRequirement(windows),
        busyMinutes: busyMinutes(windows),
        personId: null,
      });
    }
    for (const daypart of DAYPARTS) {
      if (daypart === "NIGHT") continue;
      for (const { start, end } of missing(daypart, slots.filter((s) => s.daypart === daypart).length)) {
        slots.push({ day, kind: "MINIMUM", daypart, start, end, windows: [], requires: [], busyMinutes: 0, personId: null });
      }
    }
    if (day < input.first) continue;
    slots.sort((a, b) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime() || (a.personId ?? "").localeCompare(b.personId ?? ""));
    result.set(day, slots.map((slot, index) => ({ ...slot, number: index + 1 })));
  }
  return result;
}

/**
 * The windows of a day taken from an earlier day of the same weekday
 * (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése"): the same
 * wall-clock times, some days later.
 */
export function moveWindows(windows: readonly PlanWindow[], days: number): PlanWindow[] {
  if (days === 0) return [...windows];
  return windows.map((w) => {
    const start = moveDays(w.start, days);
    const end = moveDays(w.end, days);
    // In the hour the clocks skip or repeat the end may fall before the start.
    return { ...w, start, end: end.getTime() > start.getTime() ? end : new Date(start.getTime() + (w.end.getTime() - w.start.getTime())) };
  });
}

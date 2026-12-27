import type { TimeWindow } from "@/lib/turnaround";
import { compareWindows, type PlanWindow } from "./input";
import type { PlanningSettings } from "./settings";

// One position of the plan (docs/spec/tervezo.md, "Pozíció és műszak"): a
// series of windows that makes one future shift. Pure functions; the windows
// are half-open intervals.
//
// - The shift runs from the first window's start to the last window's end,
//   pushed out to the minimum shift length; it may not exceed the maximum.
// - Between two windows in a row the gap is at least the rest; with overlap
//   allowed it may be negative by at most that much. The gap is measured
//   from the latest end so far, so a long window counts for every later one.
// - A shift longer than the break threshold needs a task-free gap of at least
//   the break length; that gap is marked as the break. Free time at the end of
//   a shift pushed out to its minimum length counts as such a gap. When it may
//   start, and the longer break of a long shift: `breaksOf`.
// - Two tasks of one flight (different task types) are for different people,
//   so they never share a position (docs/spec/jaratok.md, "Feladattípusok").

const MINUTE_MS = 60_000;

export type Violation = "REST" | "OVERLAP" | "MAX_SHIFT" | "BREAK" | "SAME_FLIGHT";

const minutes = (ms: number) => ms / MINUTE_MS;

export function sortWindows(windows: readonly PlanWindow[]): PlanWindow[] {
  return [...windows].sort(compareWindows);
}

/** The windows merged into continuous busy stretches. */
export function busyStretches(windows: readonly PlanWindow[]): TimeWindow[] {
  const stretches: TimeWindow[] = [];
  for (const window of sortWindows(windows)) {
    const last = stretches.at(-1);
    if (last && window.start.getTime() <= last.end.getTime()) {
      if (window.end.getTime() > last.end.getTime()) last.end = window.end;
    } else {
      stretches.push({ start: window.start, end: window.end });
    }
  }
  return stretches;
}

/** Minutes with at least one window: overlapping windows count once. */
export function busyMinutes(windows: readonly PlanWindow[]): number {
  return busyStretches(windows).reduce((sum, s) => sum + minutes(s.end.getTime() - s.start.getTime()), 0);
}

/** First window's start → last end, pushed out to the minimum length. Null when empty. */
export function shiftOf(windows: readonly PlanWindow[], settings: PlanningSettings): TimeWindow | null {
  if (windows.length === 0) return null;
  const start = Math.min(...windows.map((w) => w.start.getTime()));
  const end = Math.max(...windows.map((w) => w.end.getTime()), start + settings.minShiftMinutes * MINUTE_MS);
  return { start: new Date(start), end: new Date(end) };
}

/** Task-free stretches inside the shift, the pushed-out end included. */
export function freeGaps(windows: readonly PlanWindow[], settings: PlanningSettings): TimeWindow[] {
  const shift = shiftOf(windows, settings);
  if (!shift) return [];
  const stretches = busyStretches(windows);
  const gaps: TimeWindow[] = [];
  stretches.forEach((stretch, index) => {
    const nextStart = index + 1 < stretches.length ? stretches[index + 1].start : shift.end;
    if (nextStart.getTime() > stretch.end.getTime()) gaps.push({ start: stretch.end, end: nextStart });
  });
  return gaps;
}

export function shiftMinutes(windows: readonly PlanWindow[], settings: PlanningSettings): number {
  const shift = shiftOf(windows, settings);
  return shift ? minutes(shift.end.getTime() - shift.start.getTime()) : 0;
}

export function needsBreak(windows: readonly PlanWindow[], settings: PlanningSettings): boolean {
  return settings.breakMinutes > 0 && shiftMinutes(windows, settings) > settings.breakAfterMinutes;
}

/**
 * The break the plan marks (docs/tervek/beosztas-keszito.md, "Munkajogi
 * keretek"): of the gaps where the break fits and may start in time, the one
 * nearest the middle of the shift (the earlier one on a tie). A long shift
 * needs more: that fits in the same gap, or a second, later gap is marked too.
 * Empty when no break is needed, null when one is needed and does not fit.
 */
export function breaksOf(windows: readonly PlanWindow[], settings: PlanningSettings): TimeWindow[] | null {
  if (!needsBreak(windows, settings)) return [];
  return breaksIn(shiftOf(windows, settings)!, freeGaps(windows, settings), settings);
}

/** The same for a shift of given times with its free gaps in time order; the caller tells whether one is needed. */
export function breaksIn(shift: TimeWindow, gaps: readonly TimeWindow[], settings: PlanningSettings): TimeWindow[] | null {
  const at = (offset: number) => shift.start.getTime() + offset * MINUTE_MS;
  const middle = (shift.start.getTime() + shift.end.getTime()) / 2;
  const byDistance = (list: readonly TimeWindow[]) => {
    const distance = (g: TimeWindow) => Math.abs((g.start.getTime() + g.end.getTime()) / 2 - middle);
    return [...list].sort((a, b) => distance(a) - distance(b) || a.start.getTime() - b.start.getTime());
  };
  const extra = minutes(shift.end.getTime() - shift.start.getTime()) > settings.extraBreakAfterMinutes ? settings.extraBreakMinutes : 0;
  for (const first of byDistance(gaps)) {
    const start = Math.max(first.start.getTime(), at(settings.breakEarliestMinutes));
    if (start > at(settings.breakLatestMinutes)) continue;
    const length = minutes(first.end.getTime() - start);
    if (length < settings.breakMinutes) continue;
    if (length >= settings.breakMinutes + extra) return [first];
    const later = gaps.filter((g) => g.start.getTime() >= first.end.getTime() && minutes(g.end.getTime() - g.start.getTime()) >= extra);
    if (later.length > 0) return [first, byDistance(later)[0]];
  }
  return null;
}

/** The rules the position breaks, each once, in a fixed order. */
export function violations(windows: readonly PlanWindow[], settings: PlanningSettings): Violation[] {
  const found = new Set<Violation>();
  let latestEnd: number | null = null;
  for (const window of sortWindows(windows)) {
    if (latestEnd !== null) {
      const gap = minutes(window.start.getTime() - latestEnd);
      if (gap < -settings.overlapMinutes) found.add("OVERLAP");
      // An allowed overlap is not a missing rest: only one of the two is above zero.
      else if (gap >= 0 && gap < settings.restMinutes) found.add("REST");
    }
    latestEnd = Math.max(latestEnd ?? -Infinity, window.end.getTime());
  }
  if (shiftMinutes(windows, settings) > settings.maxShiftMinutes) found.add("MAX_SHIFT");
  if (!breaksOf(windows, settings)) found.add("BREAK");
  const taskOfFlight = new Map<string, string>();
  for (const window of windows) {
    if (!window.flightId) continue;
    const other = taskOfFlight.get(window.flightId);
    if (other && other !== window.taskId) found.add("SAME_FLIGHT");
    taskOfFlight.set(window.flightId, window.taskId);
  }
  return (["REST", "OVERLAP", "MAX_SHIFT", "BREAK", "SAME_FLIGHT"] as const).filter((v) => found.has(v));
}

export function fits(windows: readonly PlanWindow[], settings: PlanningSettings): boolean {
  return violations(windows, settings).length === 0;
}

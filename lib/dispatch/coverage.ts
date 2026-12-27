import { blockWindow, castsBlock, mergeWindows, type BlockSource } from "@/lib/board";
import type { PlanningSettings } from "@/lib/planning/settings";
import { availableWindows } from "@/lib/staffing/roster";
import type { TimeWindow } from "@/lib/turnaround";
import { DISPATCH } from "./limits";

// The coverage of the shifts (docs/tervek/pi-teszt.md, "Lefedettség: az
// igazságos elosztás mércéje"). Pure functions; ratios are 0..1, the spread is
// in percentage points.

const MINUTE_MS = 60_000;

/** One shift of the actual roster. */
export interface Duty extends TimeWindow {
  id: string;
  agentId: string;
  /** The Budapest day it starts on: it counts there as a whole, also over midnight. */
  day: string;
  segments: readonly BlockSource[];
}

/** A window somebody works on. */
export interface Work extends TimeWindow {
  agentId: string;
}

export const minutesOf = (window: TimeWindow) => (window.end.getTime() - window.start.getTime()) / MINUTE_MS;
export const totalMinutes = (windows: readonly TimeWindow[]) => windows.reduce((sum, window) => sum + minutesOf(window), 0);

/** The break a shift of this length needs, by the planner's settings. */
function breakLength(minutes: number, settings: PlanningSettings): number {
  if (minutes <= settings.breakAfterMinutes) return 0;
  return settings.breakMinutes + (minutes > settings.extraBreakAfterMinutes ? settings.extraBreakMinutes : 0);
}

/** The operative time of the shift without the blocks and the break. */
export function usefulMinutes(duty: Duty, settings: PlanningSettings): number {
  return Math.max(0, totalMinutes(availableWindows(duty.segments)) - breakLength(minutesOf(duty), settings));
}

/** The minutes of the shift with at least one of the windows. */
export function coveredMinutes(duty: TimeWindow, windows: readonly TimeWindow[]): number {
  const inside = windows.flatMap((window) => {
    const start = Math.max(window.start.getTime(), duty.start.getTime());
    const end = Math.min(window.end.getTime(), duty.end.getTime());
    return start < end ? [{ start: new Date(start), end: new Date(end) }] : [];
  });
  return totalMinutes(mergeWindows(inside));
}

/** The blocks of the shift, travel time included. */
export const dutyBlocks = (duty: Pick<Duty, "segments">): TimeWindow[] => duty.segments.filter(castsBlock).map(blockWindow);

export interface DutyCoverage {
  dutyId: string;
  agentId: string;
  usefulMinutes: number;
  coveredMinutes: number;
  /** Null when the shift has no useful time, e.g. a training day. */
  ratio: number | null;
}

export interface DayCoverage {
  /** The share of the useful time the day's work takes, at most 1. */
  target: number;
  /** The largest ratio less the smallest; 0 with fewer than two shifts to compare. */
  spread: number;
  duties: DutyCoverage[];
}

/** In percentage points, without the noise of the division. */
export function spreadOf(ratios: readonly number[]): number {
  if (ratios.length < 2) return 0;
  return Math.round((Math.max(...ratios) - Math.min(...ratios)) * 1e6) / 1e4;
}

export const targetOf = (workMinutes: number, useful: number) => (useful > 0 ? Math.min(1, workMinutes / useful) : 0);

/** The coverage of one day's shifts; `openMinutes` is the work nobody has yet. */
export function dayCoverage(duties: readonly Duty[], work: readonly Work[], openMinutes: number, settings: PlanningSettings): DayCoverage {
  const rows = duties.map((duty) => {
    const useful = usefulMinutes(duty, settings);
    const covered = coveredMinutes(duty, work.filter((window) => window.agentId === duty.agentId));
    return { dutyId: duty.id, agentId: duty.agentId, usefulMinutes: useful, coveredMinutes: covered, ratio: useful > 0 ? covered / useful : null };
  });
  const counted = rows.filter((row) => row.ratio !== null);
  const sum = (key: "usefulMinutes" | "coveredMinutes") => counted.reduce((total, row) => total + row[key], 0);
  return {
    target: targetOf(sum("coveredMinutes") + openMinutes, sum("usefulMinutes")),
    spread: spreadOf(counted.map((row) => row.ratio!)),
    duties: rows,
  };
}

export type LoadLevel = "OVERLOADED" | "IDLE";

/** Worth a warning: nearly no free time, or hardly any work. */
export function loadLevel(ratio: number | null): LoadLevel | null {
  if (ratio === null) return null;
  if (ratio * 100 > DISPATCH.overloadedPercent) return "OVERLOADED";
  return ratio * 100 < DISPATCH.idlePercent ? "IDLE" : null;
}

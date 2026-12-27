import { addMinutes, type TimeWindow } from "@/lib/turnaround";
import type { PlannedSegment, WindowSegments } from "./segments";

// The timeline of one flight's task as it is shown
// (docs/tervek/feladat-idovonal.md, "Hol látszik"). Pure.

/** What the views need of a task. */
export interface TaskTimelineData {
  windows: WindowSegments[];
  arrivalAnchor: Date | null;
  departureAnchor: Date | null;
  completed: boolean;
}

/** Of a segment without a colour of its own. */
export const DEFAULT_COLOR = "#bae6fd";

/** Room on both sides of a window. */
export const MARGIN_MINUTES = 5;

/**
 * What the view of a window covers: the window, and what reaches out of it
 * (an end set by the clock, or a recorded time).
 */
export function windowRange({ window, segments }: WindowSegments): TimeWindow {
  const times = segments.flatMap((s) => [s, ...s.parts]).flatMap((s) => [s.start, s.end, s.actualStart, s.actualEnd]);
  const all = [window.start, window.end, ...times.filter((time) => time !== null)].map(Number);
  return { start: addMinutes(new Date(Math.min(...all)), -MARGIN_MINUTES), end: addMinutes(new Date(Math.max(...all)), MARGIN_MINUTES) };
}

/** The plan only, for those who may not see what is recorded on the task. */
export function withoutRecords(windows: readonly WindowSegments[]): WindowSegments[] {
  const plan = (s: PlannedSegment): PlannedSegment => ({ ...s, actualStart: null, actualEnd: null, parts: s.parts.map(plan) });
  return windows.map(({ window, segments }) => ({ window, segments: segments.map(plan) }));
}

/** Started, and the milestone of its end is still to be recorded. */
export function isRunning(segment: PlannedSegment, completed: boolean): boolean {
  return !completed && segment.actualStart !== null && segment.actualEnd === null && segment.endLinked;
}

/**
 * The recorded time of a segment as a bar: up to now while it is running, and
 * a mark with no length when only one of its ends is known. Null without a record.
 */
export function actualBar(segment: PlannedSegment, now: Date, completed: boolean): TimeWindow | null {
  const start = segment.actualStart ?? segment.actualEnd;
  if (!start) return null;
  const end = segment.actualEnd ?? (isRunning(segment, completed) ? now : start);
  return { start, end: end < start ? start : end };
}

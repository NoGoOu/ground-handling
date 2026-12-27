import {
  addMinutes,
  BOTH_PARTS,
  computeTimeline,
  diffMinutes,
  hasPart,
  MAX_TEMPLATE_MINUTES,
  partsKind,
  type Anchor,
  type FlightKind,
  type MilestoneDef,
  type OccupancyWindow,
  type TemplateParams,
  type TemplateParts,
  type TimeWindow,
  type Timeline,
} from "@/lib/turnaround";
import { anchorTime, plannedEndAt, toOffset, type SegmentDef } from "./segments";
import type { SourceEnd, SourceSegment } from "./source";

// The steps of the segment editor (docs/tervek/feladat-idovonal.md,
// "Szerkesztő (a sablon admin felületén)"). Pure: each gives a new draft and leaves the old one, so it can
// be undone. The times are those of a sample flight; the draft keeps offsets.

/** What is edited: the edges of the windows and the segments in them. */
export interface TimelineDraft {
  params: TemplateParams;
  segments: SourceSegment[];
}

export type Side = "start" | "end";

/** What the sample flight is made with; a milestone's id is its code here. */
export interface TimelineFrame {
  parts: TemplateParts;
  milestones: readonly MilestoneDef[];
}

/** The length of a new segment, in minutes; a placeholder, it is edited anyway. */
export const NEW_SEGMENT_MINUTES = 10;

const CASES: readonly FlightKind[] = ["TURNAROUND", "ARRIVAL_ONLY", "DEPARTURE_ONLY"];

/** The cases a template with these parts can have. */
export function casesOf(parts: TemplateParts): FlightKind[] {
  const kind = partsKind("TURNAROUND", parts);
  return kind === "TURNAROUND" ? [...CASES] : kind ? [kind] : [];
}

/** The task of a sample flight, on time, that lands at `arrival` and stays `groundMinutes`. */
export function sampleTimeline(frame: TimelineFrame, params: TemplateParams, kind: FlightKind, arrival: Date, groundMinutes: number): Timeline {
  return computeTimeline({
    flight: {
      sta: hasPart(kind, "ARRIVAL_PART") ? arrival : null,
      std: hasPart(kind, "DEPARTURE_PART") ? addMinutes(arrival, groundMinutes) : null,
    },
    params,
    milestones: frame.milestones,
    recorded: new Map(),
    templateParts: frame.parts,
  });
}

/** The shortest ground time at which a turnaround splits in two (time rule 8). */
export function splitGroundMinutes(params: TemplateParams): number {
  return params.afterArrivalMinutes + params.minBreakMinutes + params.beforeDepartureMinutes;
}

const linkById = ({ anchor, offsetMinutes, milestoneCode }: SourceEnd) => ({ anchor, offsetMinutes, milestoneId: milestoneCode });

/** In the form the times are computed from, for a frame whose milestones go by their codes. */
export function toDefs(segments: readonly SourceSegment[]): SegmentDef[] {
  return segments.map((s) => ({ ...s, start: linkById(s.start), end: linkById(s.end) }));
}

export function endTime(timeline: Timeline, end: SourceEnd): Date {
  return plannedEndAt(timeline, linkById(end));
}

const patched = (segments: readonly SourceSegment[], id: string, patch: (segment: SourceSegment) => SourceSegment) =>
  segments.map((s) => (s.id === id ? patch(s) : s));

/** An end with a milestone is where that is, whatever its offset. */
const shifted = (end: SourceEnd, minutes: number): SourceEnd => (end.milestoneCode ? end : { ...end, offsetMinutes: end.offsetMinutes + minutes });

/** Both ends by the same, with its parts; a segment with a linked end stays. */
export function moveSegment(segments: readonly SourceSegment[], id: string, minutes: number): SourceSegment[] {
  const moved = segments.find((s) => s.id === id);
  if (!moved || !canMove(moved)) return [...segments];
  return segments.map((s) => (s.id === id || s.parentId === id ? { ...s, start: shifted(s.start, minutes), end: shifted(s.end, minutes) } : s));
}

export const canMove = (segment: SourceSegment) => !segment.start.milestoneCode && !segment.end.milestoneCode;

/** One end; the parts stay. */
export function resizeSegment(segments: readonly SourceSegment[], id: string, side: Side, minutes: number): SourceSegment[] {
  return patched(segments, id, (s) => ({ ...s, [side]: shifted(s[side], minutes) }));
}

const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/**
 * How far a drag may take a segment: its body to the edges of the window, one
 * end also only up to the other. One that is out already can come back.
 */
export function limitDrag(timeline: Timeline, window: TimeWindow, segment: SourceSegment, grip: Side | "body", minutes: number): number {
  const [start, end] = [endTime(timeline, segment.start), endTime(timeline, segment.end)];
  const toStart = Math.min(diffMinutes(window.start, start), 0);
  const toEnd = Math.max(diffMinutes(window.end, end), 0);
  const inner = Math.max(diffMinutes(end, start) - 1, 0);
  const rounded = Math.round(minutes);
  if (grip === "start") return between(rounded, toStart, inner);
  if (grip === "end") return between(rounded, -inner, toEnd);
  return between(rounded, toStart, toEnd);
}

/** Which of the four values the edge of a window is. */
export function edgeParam(part: OccupancyWindow["part"], side: Side): keyof TemplateParams {
  if (side === "start") return part === "DEPARTURE_PART" ? "beforeDepartureMinutes" : "beforeArrivalMinutes";
  return part === "ARRIVAL_PART" ? "afterArrivalMinutes" : "afterDepartureMinutes";
}

export function moveEdge(params: TemplateParams, part: OccupancyWindow["part"], side: Side, minutes: number): TemplateParams {
  const key = edgeParam(part, side);
  return { ...params, [key]: between(params[key] + (side === "start" ? -1 : 1) * Math.round(minutes), 0, MAX_TEMPLATE_MINUTES) };
}

/** An end at a time of the sample flight, counted from the anchor. */
export function endAt(timeline: Timeline, anchor: Anchor, time: Date): SourceEnd {
  return { anchor, offsetMinutes: toOffset(time, anchorTime(timeline, anchor)), milestoneCode: null };
}

export function setEnd(segments: readonly SourceSegment[], id: string, side: Side, end: SourceEnd): SourceSegment[] {
  return patched(segments, id, (s) => ({ ...s, [side]: end }));
}

export function renameSegment(segments: readonly SourceSegment[], id: string, look: Partial<Pick<SourceSegment, "name" | "color">>): SourceSegment[] {
  return patched(segments, id, (s) => ({ ...s, ...look }));
}

/** With its parts. */
export function removeSegment(segments: readonly SourceSegment[], id: string): SourceSegment[] {
  return segments.filter((s) => s.id !== id && s.parentId !== id);
}

function freeId(segments: readonly SourceSegment[], kind: FlightKind): string {
  const taken = new Set(segments.map((s) => s.id));
  let n = 1;
  while (taken.has(`${kind}-${n}`)) n++;
  return `${kind}-${n}`;
}

/** The anchor a time is told from on its own: the departure from the departure on. */
export function anchorFor(kind: FlightKind, timeline: Timeline, time: Date): Anchor {
  if (kind !== "TURNAROUND") return kind === "ARRIVAL_ONLY" ? "ARRIVAL" : "DEPARTURE";
  return time >= timeline.departureAnchor! ? "DEPARTURE" : "ARRIVAL";
}

/** Where a segment goes that is added without a place: the first free time of the window, or else its start. */
export function firstFree(timeline: Timeline, window: TimeWindow, segments: readonly SourceSegment[]): Date {
  let free = window.start;
  const taken = segments
    .filter((s) => s.parentId === null)
    .map((s) => ({ start: endTime(timeline, s.start), end: endTime(timeline, s.end) }))
    .sort((a, b) => +a.start - +b.start);
  for (const { start, end } of taken) {
    if (start > free) break;
    if (end > free) free = end;
  }
  return free < window.end ? free : window.start;
}

export interface Added {
  segments: SourceSegment[];
  id: string;
}

/** A new segment from a time of the sample flight, cut at the end of the window. */
export function addSegment(
  segments: readonly SourceSegment[],
  { kind, timeline, window, at, name, color }: { kind: FlightKind; timeline: Timeline; window: TimeWindow; at: Date; name: string; color: string | null },
): Added {
  const latest = addMinutes(window.end, -Math.min(NEW_SEGMENT_MINUTES, diffMinutes(window.end, window.start)));
  const start = at < window.start ? window.start : at > latest ? latest : at;
  const end = addMinutes(start, Math.min(NEW_SEGMENT_MINUTES, diffMinutes(window.end, start)));
  const anchor = anchorFor(kind, timeline, start);
  const id = freeId(segments, kind);
  const order = Math.max(0, ...segments.filter((s) => s.case === kind).map((s) => s.order)) + 1;
  return { id, segments: [...segments, { id, case: kind, parentId: null, order, name, color, start: endAt(timeline, anchor, start), end: endAt(timeline, anchor, end) }] };
}

/** The rows follow the clock, on a flight with the shortest ground time. */
export function arranged(frame: TimelineFrame, { params, segments }: TimelineDraft): TimelineDraft {
  const at = new Date(0);
  const next = casesOf(BOTH_PARTS).flatMap((kind) => {
    const own = segments.filter((s) => s.case === kind);
    if (own.length === 0) return [];
    const timeline = sampleTimeline({ ...frame, parts: BOTH_PARTS }, params, kind, at, params.minTurnaroundMinutes);
    const start = new Map(own.map((s) => [s.id, +endTime(timeline, s.start)]));
    const inOrder = [...own].sort((a, b) => start.get(a.id)! - start.get(b.id)! || a.order - b.order);
    const parents = inOrder.filter((s) => s.parentId === null);
    const numbered = (rows: SourceSegment[]) => rows.map((s, i) => ({ ...s, order: i + 1 }));
    return [...numbered(parents), ...parents.flatMap((p) => numbered(inOrder.filter((s) => s.parentId === p.id)))];
  });
  return { params, segments: next };
}

/** Whether two drafts say the same; the order the segments are listed in does not count. */
export function sameDraft(a: TimelineDraft, b: TimelineDraft): boolean {
  return JSON.stringify(plain(a)) === JSON.stringify(plain(b));
}

const plainEnd = ({ anchor, offsetMinutes, milestoneCode }: SourceEnd) => [anchor, offsetMinutes, milestoneCode];

function plain({ params: p, segments }: TimelineDraft) {
  return [
    [p.minTurnaroundMinutes, p.beforeArrivalMinutes, p.afterArrivalMinutes, p.beforeDepartureMinutes, p.afterDepartureMinutes, p.minBreakMinutes],
    segments
      .map((s) => [s.id, s.case, s.parentId, s.order, s.name, s.color, plainEnd(s.start), plainEnd(s.end)])
      .sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)),
  ];
}

export interface History<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
}

export const HISTORY_STEPS = 100;

export const historyOf = <T>(present: T): History<T> => ({ past: [], present, future: [] });

export function commit<T>({ past, present }: History<T>, next: T): History<T> {
  return { past: [...past, present].slice(-HISTORY_STEPS), present: next, future: [] };
}

export function undo<T>(history: History<T>): History<T> {
  const { past, present, future } = history;
  return past.length === 0 ? history : { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] };
}

export function redo<T>(history: History<T>): History<T> {
  const { past, present, future } = history;
  return future.length === 0 ? history : { past: [...past, present], present: future[0], future: future.slice(1) };
}

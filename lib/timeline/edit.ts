import {
  addMinutes,
  BOTH_PARTS,
  computeTimeline,
  diffMinutes,
  hasPart,
  MAX_TEMPLATE_MINUTES,
  milestonesFor,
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
  return anchorIn(kind, timeline.departureAnchor && time >= timeline.departureAnchor ? "DEPARTURE" : "ARRIVAL");
}

/** Where a segment goes that is added without a place: the first time none of the others has, or else the start. */
export function firstFree(timeline: Timeline, window: TimeWindow, others: readonly SourceSegment[]): Date {
  let free = window.start;
  const taken = others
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

interface NewSegment {
  kind: FlightKind;
  timeline: Timeline;
  window: TimeWindow;
  at: Date;
  name: string;
  color: string | null;
  parentId?: string | null;
  minutes?: number;
}

/** A new segment from a time of the sample flight, inside the window. */
export function addSegment(
  segments: readonly SourceSegment[],
  { kind, timeline, window, at, name, color, parentId = null, minutes = NEW_SEGMENT_MINUTES }: NewSegment,
): Added {
  const length = Math.min(minutes, diffMinutes(window.end, window.start));
  const latest = addMinutes(window.end, -length);
  const start = at < window.start ? window.start : at > latest ? latest : at;
  const end = addMinutes(start, length);
  const anchor = anchorFor(kind, timeline, start);
  const id = freeId(segments, kind);
  const order = Math.max(0, ...segments.filter((s) => s.case === kind).map((s) => s.order)) + 1;
  return { id, segments: [...segments, { id, case: kind, parentId, order, name, color, start: endAt(timeline, anchor, start), end: endAt(timeline, anchor, end) }] };
}

/** A part of a segment, on its first free time; at first it takes up at most half of it. */
export function addPart(segments: readonly SourceSegment[], timeline: Timeline, parent: SourceSegment, name: string): Added {
  const start = endTime(timeline, parent.start);
  const end = endTime(timeline, parent.end);
  const window = { start, end: end < start ? start : end };
  const minutes = Math.min(NEW_SEGMENT_MINUTES, Math.ceil(diffMinutes(window.end, start) / 2));
  const at = firstFree(timeline, window, segments.filter((s) => s.parentId === parent.id));
  return addSegment(segments, { kind: parent.case, timeline, window, at, name, color: parent.color, parentId: parent.id, minutes });
}

/** The milestones an end can be linked to in a case. */
export function milestonesOf(frame: TimelineFrame, kind: FlightKind): MilestoneDef[] {
  return milestonesFor(partsKind(kind, frame.parts), frame.milestones);
}

const anchorIn = (kind: FlightKind, anchor: Anchor): Anchor => (kind === "TURNAROUND" ? anchor : kind === "ARRIVAL_ONLY" ? "ARRIVAL" : "DEPARTURE");

/** An end at a milestone; the milestone's own offset stays with it, for a set without that milestone. */
export function linkedEnd(kind: FlightKind, milestone: MilestoneDef): SourceEnd {
  return { anchor: anchorIn(kind, milestone.anchor), offsetMinutes: milestone.offsetMinutes, milestoneCode: milestone.code };
}

/** Without a link it stays where it is on the sample flight. */
export function unlinkedEnd(kind: FlightKind, timeline: Timeline, end: SourceEnd): SourceEnd {
  return endAt(timeline, anchorIn(kind, end.anchor), endTime(timeline, end));
}

/** Segments put to others under ids of their own; the parts follow theirs. */
function joined(segments: readonly SourceSegment[], more: readonly SourceSegment[]): SourceSegment[] {
  const all = [...segments];
  const ids = new Map<string, string>();
  for (const s of [...more].sort((a, b) => Number(a.parentId !== null) - Number(b.parentId !== null))) {
    const id = freeId(all, s.case);
    ids.set(s.id, id);
    all.push({ ...s, id, parentId: s.parentId === null ? null : ids.get(s.parentId)! });
  }
  return all;
}

/**
 * The segments of a case taken over from another, in the place of its own. An
 * anchor the case does not have is replaced on a flight with the shortest
 * ground time; what is out of the window there is left out.
 */
export function copyCase(frame: TimelineFrame, { params, segments }: TimelineDraft, from: FlightKind, to: FlightKind): TimelineDraft {
  const [source, target] = [from, to].map((kind) => sampleTimeline(frame, params, kind, new Date(0), params.minTurnaroundMinutes));
  const { windows } = target.shape;
  const window = { start: windows[0].start, end: windows[windows.length - 1].end };
  const codes = new Set(milestonesOf(frame, to).map((m) => m.code));
  const end = (e: SourceEnd): SourceEnd =>
    e.milestoneCode && codes.has(e.milestoneCode)
      ? { ...e, anchor: anchorIn(to, e.anchor) }
      : endAt(target, anchorIn(to, e.anchor), endTime(source, e));
  const inside = (s: SourceSegment) => endTime(source, s.start) < window.end && endTime(source, s.end) > window.start;
  const taken = segments.filter((s) => s.case === from && inside(s));
  const kept = new Set(taken.map((s) => s.id));
  const copies = taken
    .filter((s) => s.parentId === null || kept.has(s.parentId))
    .map((s) => ({ ...s, case: to, start: end(s.start), end: end(s.end) }));
  return { params, segments: joined(segments.filter((s) => s.case !== to), copies) };
}

const WINDOW_KEYS = ["beforeArrivalMinutes", "afterArrivalMinutes", "beforeDepartureMinutes", "afterDepartureMinutes"] as const;

/**
 * The timeline of another airline or task type with these segments in the
 * place of its own, in the cases both have. A link its milestone set does not
 * have becomes a plain time.
 */
export function copyTo(
  source: { frame: TimelineFrame; draft: TimelineDraft },
  target: { frame: TimelineFrame; draft: TimelineDraft },
  withWindows: boolean,
): TimelineDraft {
  const { params, segments } = source.draft;
  const cases = casesOf(source.frame.parts).filter((kind) => casesOf(target.frame.parts).includes(kind));
  const copies = cases.flatMap((kind) => {
    const timeline = sampleTimeline(source.frame, params, kind, new Date(0), params.minTurnaroundMinutes);
    const codes = new Set(milestonesOf(target.frame, kind).map((m) => m.code));
    const end = (e: SourceEnd) => (e.milestoneCode && !codes.has(e.milestoneCode) ? unlinkedEnd(kind, timeline, e) : e);
    return segments.filter((s) => s.case === kind).map((s) => ({ ...s, start: end(s.start), end: end(s.end) }));
  });
  return {
    params: withWindows ? { ...target.draft.params, ...Object.fromEntries(WINDOW_KEYS.map((key) => [key, params[key]])) } : target.draft.params,
    segments: joined(target.draft.segments.filter((s) => !cases.includes(s.case)), copies),
  };
}

/** The links that no milestone answers are plain times, as in the templates made from it. */
export function knownLinks(frame: TimelineFrame, segments: readonly SourceSegment[]): SourceSegment[] {
  const codes = new Set(frame.milestones.map((m) => m.code));
  const end = (e: SourceEnd) => (e.milestoneCode && !codes.has(e.milestoneCode) ? { ...e, milestoneCode: null } : e);
  return segments.map((s) => ({ ...s, start: end(s.start), end: end(s.end) }));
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

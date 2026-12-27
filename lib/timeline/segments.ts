import { addMinutes, diffMinutes, type Anchor, type FlightKind, type OccupancyWindow, type Timeline } from "@/lib/turnaround";

// The segments of a task's time (docs/tervek/feladat-idovonal.md, "Szakaszok"),
// e.g. boarding. Pure. They are a plan only: the occupancy, the assignment and
// the demand count the windows.

/** One end of a segment: minutes from an anchor, or the time of a milestone. */
export interface SegmentEnd {
  anchor: Anchor;
  offsetMinutes: number;
  /** With a milestone its planned time counts, and its record gives the actual one. */
  milestoneId: string | null;
  /** Set on one flight's task: the end keeps its own offset, and the milestone gives only the actual time. */
  own?: boolean;
  /** Set on one flight's task, by the clock (ISO): it stays when the flight is late. */
  fixedAt?: string;
}

export interface SegmentDef {
  id: string;
  /** The window it belongs to; a long turnaround has the arrival's and the departure's. */
  case: FlightKind;
  /** The segment it is a part of; one level only. */
  parentId: string | null;
  order: number;
  name: string;
  color: string | null;
  start: SegmentEnd;
  end: SegmentEnd;
}

/** A segment as the database has it (TemplateSegment). */
export interface SegmentRow extends Omit<SegmentDef, "start" | "end"> {
  startAnchor: Anchor;
  startOffsetMinutes: number;
  startMilestoneId: string | null;
  endAnchor: Anchor;
  endOffsetMinutes: number;
  endMilestoneId: string | null;
}

export function toSegmentDef(row: SegmentRow): SegmentDef {
  return {
    id: row.id,
    case: row.case,
    parentId: row.parentId,
    order: row.order,
    name: row.name,
    color: row.color,
    start: { anchor: row.startAnchor, offsetMinutes: row.startOffsetMinutes, milestoneId: row.startMilestoneId },
    end: { anchor: row.endAnchor, offsetMinutes: row.endOffsetMinutes, milestoneId: row.endMilestoneId },
  };
}

export interface PlannedSegment {
  id: string;
  name: string;
  color: string | null;
  start: Date;
  end: Date;
  /** The end is set by the clock on this task and does not follow the flight. */
  fixedStart: boolean;
  fixedEnd: boolean;
  /**
   * The ground time is too short for it: it stays at its start, with no
   * length, or at its end when that is the one set by the clock.
   */
  reversed: boolean;
  /** It would reach out of the window: an end that follows the flight is cut there. */
  outside: boolean;
  /** A milestone gives its actual end. */
  endLinked: boolean;
  /** Recorded at the linked milestones; null without a link or a record. */
  actualStart: Date | null;
  actualEnd: Date | null;
  /** Its own parts; they have none. */
  parts: PlannedSegment[];
}

export interface WindowSegments {
  window: OccupancyWindow;
  segments: PlannedSegment[];
}

/** A long turnaround has the segments of an arrival and of a departure, as its windows. */
const CASE_OF: Record<OccupancyWindow["part"], FlightKind> = {
  WHOLE: "TURNAROUND",
  ARRIVAL_PART: "ARRIVAL_ONLY",
  DEPARTURE_PART: "DEPARTURE_ONLY",
};

/** The clock time as an offset, the form a template keeps. */
export function toOffset(time: Date, anchor: Date): number {
  return diffMinutes(time, anchor);
}

type Anchors = Pick<Timeline, "arrivalAnchor" | "departureAnchor">;

/** The time of an anchor; as a milestone, an end counts from the one there is (time rule 11). */
export function anchorTime({ arrivalAnchor: arrival, departureAnchor: departure }: Anchors, anchor: Anchor): Date {
  return (anchor === "ARRIVAL" ? (arrival ?? departure) : (departure ?? arrival))!;
}

/** The planned time of a segment's end, also when it reaches out of the window. */
export function plannedEndAt(timeline: Anchors & Pick<Timeline, "rows">, end: SegmentEnd): Date {
  if (end.fixedAt) return new Date(end.fixedAt);
  const row = end.milestoneId && !end.own ? timeline.rows.find((r) => r.milestone.id === end.milestoneId) : undefined;
  return row?.planned ?? addMinutes(anchorTime(timeline, end.anchor), end.offsetMinutes);
}

/** The segments of each window of the task, with their times on this flight. */
export function planSegments(
  timeline: Pick<Timeline, "arrivalAnchor" | "departureAnchor" | "shape" | "rows">,
  segments: readonly SegmentDef[],
): WindowSegments[] {
  const rows = new Map(timeline.rows.map((row) => [row.milestone.id, row]));
  const plannedEnd = (end: SegmentEnd) => plannedEndAt(timeline, end);
  const actualEnd = (end: SegmentEnd) => (end.milestoneId ? (rows.get(end.milestoneId)?.actual ?? null) : null);

  const plan = (def: SegmentDef, window: OccupancyWindow): PlannedSegment => {
    const start = plannedEnd(def.start);
    const end = plannedEnd(def.end);
    const within = (time: Date) => (time < window.start ? window.start : time > window.end ? window.end : time);
    const shownStart = def.start.fixedAt ? start : within(start);
    const shownEnd = def.end.fixedAt ? end : within(end);
    const crossed = shownEnd < shownStart;
    const endStays = !!def.end.fixedAt && !def.start.fixedAt;
    return {
      id: def.id,
      name: def.name,
      color: def.color,
      start: crossed && endStays ? shownEnd : shownStart,
      end: crossed && !endStays ? shownStart : shownEnd,
      fixedStart: !!def.start.fixedAt,
      fixedEnd: !!def.end.fixedAt,
      reversed: end < start,
      outside: [start, end].some((time) => +within(time) !== +time),
      endLinked: !!def.end.milestoneId && rows.has(def.end.milestoneId),
      actualStart: actualEnd(def.start),
      actualEnd: actualEnd(def.end),
      parts: [],
    };
  };

  return timeline.shape.windows.map((window) => {
    const own = segments.filter((def) => def.case === CASE_OF[window.part]).sort((a, b) => a.order - b.order);
    return {
      window,
      segments: own
        .filter((def) => def.parentId === null)
        .map((def) => ({ ...plan(def, window), parts: own.filter((part) => part.parentId === def.id).map((part) => plan(part, window)) })),
    };
  });
}

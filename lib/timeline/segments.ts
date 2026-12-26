import type { Anchor, FlightKind } from "@/lib/turnaround";

// The segments of a task's time (docs/tervek/feladat-idovonal.md, "Szakaszok"),
// e.g. boarding. Pure. They are a plan only: the occupancy, the assignment and
// the demand count the windows.

/** One end of a segment: minutes from an anchor, or the time of a milestone. */
export interface SegmentEnd {
  anchor: Anchor;
  offsetMinutes: number;
  /** With a milestone its planned time counts, and its record gives the actual one. */
  milestoneId: string | null;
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

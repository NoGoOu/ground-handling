import { z } from "zod";
import type { SegmentDef } from "./segments";
import type { StarterSegment } from "./starter";

// The segments an airline's times keep (docs/tervek/feladat-idovonal.md,
// "Szakaszok"): AirlineTime.segments. As in a template, but linked to a
// milestone by its code, since each template has milestones of its own. Pure.

const end = z.object({
  anchor: z.enum(["ARRIVAL", "DEPARTURE"]),
  offsetMinutes: z.number().int(),
  milestoneCode: z.string().nullable(),
});

export const sourceSegmentSchema = z.object({
  id: z.string(),
  case: z.enum(["TURNAROUND", "ARRIVAL_ONLY", "DEPARTURE_ONLY"]),
  parentId: z.string().nullable(),
  order: z.number().int(),
  name: z.string(),
  color: z.string().nullable(),
  start: end,
  end,
});

export type SourceSegment = z.output<typeof sourceSegmentSchema>;

export type SourceEnd = SourceSegment["start"];

/** Null when there are none, or the value is not a list of segments. */
export function readSourceSegments(value: unknown): SourceSegment[] | null {
  const parsed = z.array(sourceSegmentSchema).min(1).safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function starterSource(segments: readonly StarterSegment[]): SourceSegment[] {
  return segments.map((s) => ({
    id: `${s.case}-${s.order}`,
    case: s.case,
    parentId: null,
    order: s.order,
    name: s.name,
    color: null,
    start: { anchor: s.startAnchor, offsetMinutes: s.startOffsetMinutes, milestoneCode: null },
    end: { anchor: s.endAnchor, offsetMinutes: s.endOffsetMinutes, milestoneCode: null },
  }));
}

/** A template's segments in the form the times keep. */
export function toSource(segments: readonly SegmentDef[], milestones: readonly { id: string; code: string }[]): SourceSegment[] {
  const codes = new Map(milestones.map((m) => [m.id, m.code]));
  const side = ({ anchor, offsetMinutes, milestoneId }: SegmentDef["start"]) => ({
    anchor,
    offsetMinutes,
    milestoneCode: milestoneId ? (codes.get(milestoneId) ?? null) : null,
  });
  return segments.map((s) => ({ id: s.id, case: s.case, parentId: s.parentId, order: s.order, name: s.name, color: s.color, start: side(s.start), end: side(s.end) }));
}

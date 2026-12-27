import { z } from "zod";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { formatTimeOnDay, parseLocalDateTime, toLocalDate } from "@/lib/time";
import { MAX_TEMPLATE_MINUTES, addMinutes, type FlightKind, type Timeline } from "@/lib/turnaround";
import { anchorTime, type SegmentDef, type SegmentEnd } from "./segments";
import { sourceSegmentSchema, toSource } from "./source";
import { formatRelative, parseClock, parseEnd } from "./time-text";

// The segments of one flight's task, once one was set by hand
// (docs/spec/feladat-idovonal.md, "Egy járat szakaszai"): Task.segments, a copy of the
// template's. An end follows the flight, or stays where the clock was set. Pure.

const end = sourceSegmentSchema.shape.start.extend({
  /** Linked, but with an offset of its own as the plan. */
  own: z.boolean().optional(),
  /** By the clock. */
  fixedAt: z.iso.datetime().optional(),
});

const ownSegmentSchema = sourceSegmentSchema.extend({ start: end, end });

export type OwnEnd = z.output<typeof end>;
export type OwnSegment = z.output<typeof ownSegmentSchema>;

/** The two ends as the log keeps them. */
export const ownEndsSchema = z.object({ start: end, end });
export type OwnEnds = z.output<typeof ownEndsSchema>;

type Codes = readonly { id: string; code: string }[];
type Anchors = Pick<Timeline, "arrivalAnchor" | "departureAnchor">;

/** Null when the task has the template's. */
export function readOwnSegments(value: unknown): OwnSegment[] | null {
  const parsed = z.array(ownSegmentSchema).safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The template's segments as the first state of a task's own. */
export function ownFrom(segments: readonly SegmentDef[], milestones: Codes): OwnSegment[] {
  return toSource(segments, milestones);
}

/** Linked by code: the task may get a new version of its template, with new milestones. */
export function toDefs(segments: readonly OwnSegment[], milestones: Codes): SegmentDef[] {
  const ids = new Map(milestones.map((m) => [m.code, m.id]));
  const side = ({ milestoneCode, ...rest }: OwnEnd): SegmentEnd => ({ ...rest, milestoneId: milestoneCode ? (ids.get(milestoneCode) ?? null) : null });
  return segments.map((s) => ({ ...s, start: side(s.start), end: side(s.end) }));
}

/** The end takes the planned time of its milestone. */
export const followsMilestone = (end: OwnEnd) => !!end.milestoneCode && !end.own && !end.fixedAt;

/** Tells two states of an end apart: a save over a newer one is refused. */
export const endStamp = (end: OwnEnd) => [end.anchor, end.offsetMinutes, end.milestoneCode ?? "", end.own ? "own" : "", end.fixedAt ?? ""].join("|");

/** The end in its field: "É+10", "11:40" when set by the clock, nothing when the milestone gives it. */
export function endText(end: OwnEnd, day: string): string {
  if (followsMilestone(end)) return "";
  return end.fixedAt ? formatTimeOnDay(new Date(end.fixedAt), day) : formatRelative(end.anchor, end.offsetMinutes);
}

/** The clock time on the day that brings it nearest to the anchor. */
function nearest(clock: Date, base: Date): Date | null {
  const time = clock.toISOString().slice(11, 16);
  const days = [-1, 0, 1].map((n) => toLocalDate(addMinutes(base, n * 24 * 60)));
  const found = days.map((day) => parseLocalDateTime(`${day}T${time}`)).filter((at) => at !== null);
  return found.sort((a, b) => Math.abs(+a - +base) - Math.abs(+b - +base))[0] ?? null;
}

/**
 * What was typed over an end; null when it is no time. A clock time stays, an
 * offset follows the flight, and nothing gives the end back to its milestone.
 */
export function readEnd(text: string, end: OwnEnd, kind: FlightKind, timeline: Anchors, day: string): OwnEnd | null {
  const typed = text.trim();
  if (typed === endText(end, day)) return end;
  const { anchor, offsetMinutes, milestoneCode } = end;
  if (typed === "") return milestoneCode ? { anchor, offsetMinutes, milestoneCode } : null;
  // An arrival has no departure to count from, also when the flight has one.
  const anchors: Anchors = {
    arrivalAnchor: kind === "DEPARTURE_ONLY" ? null : timeline.arrivalAnchor,
    departureAnchor: kind === "ARRIVAL_ONLY" ? null : timeline.departureAnchor,
  };
  const clock = parseClock(typed);
  if (clock) {
    const at = nearest(clock, anchorTime(timeline, anchor));
    return at && { anchor, offsetMinutes, milestoneCode, fixedAt: at.toISOString() };
  }
  const read = parseEnd(typed, anchor, anchors);
  if (!read || Math.abs(read.offsetMinutes) > MAX_TEMPLATE_MINUTES) return null;
  return { ...read, milestoneCode, ...(milestoneCode ? { own: true } : {}) };
}

/** An end as the log tells it. */
export function describeEnd(end: OwnEnd, milestoneNames: ReadonlyMap<string, string>, day: string): string {
  const t = messages.timeline.shown;
  if (followsMilestone(end)) return milestoneNames.get(end.milestoneCode!) ?? end.milestoneCode!;
  return end.fixedAt ? fmt(t.fixedTime, { time: endText(end, day) }) : endText(end, day);
}

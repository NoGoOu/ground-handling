import { messages } from "@/lib/messages";
import { diffMinutes, type Anchor, type Timeline } from "@/lib/turnaround";
import { anchorTime, plannedEndAt, toOffset } from "./segments";
import type { SourceEnd, SourceSegment } from "./source";

// The time of a segment's end as text (docs/tervek/feladat-idovonal.md,
// "Szakaszok", relative and absolute time): "É+10" from the anchor, or "12:10"
// on the clock of the sample flight. The sample's times are plain clock times,
// kept as UTC. Pure.

/** From the anchor, or on the clock. */
export type TimeForm = "relative" | "clock";

const LETTERS = messages.timeline.anchorLetters;
const DAY = 24 * 60;

export function formatClock(time: Date): string {
  return time.toISOString().slice(11, 16);
}

/** "12:10" on the first day; null when it is no time. */
export function parseClock(text: string): Date | null {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours < 24 && minutes < 60 ? new Date((hours * 60 + minutes) * 60_000) : null;
}

export function formatRelative(anchor: Anchor, offsetMinutes: number): string {
  if (offsetMinutes === 0) return LETTERS[anchor];
  return `${LETTERS[anchor]}${offsetMinutes > 0 ? "+" : "−"}${Math.abs(offsetMinutes)}`;
}

/**
 * What was typed, as an end; null when it is neither form, or its anchor is not
 * on this flight. Without a letter it counts from the end's own anchor.
 */
export function parseEnd(text: string, anchor: Anchor, timeline: Pick<Timeline, "arrivalAnchor" | "departureAnchor">): SourceEnd | null {
  const typed = text.trim().toUpperCase().replace(/[−–]/g, "-").replace(/\s+/g, "");
  const clock = parseClock(typed);
  if (clock) {
    // The day nearest to the anchor: a night flight goes over midnight.
    const base = anchorTime(timeline, anchor);
    const minutes = diffMinutes(clock, base);
    const offsetMinutes = minutes - Math.round(minutes / DAY) * DAY;
    return { anchor, offsetMinutes, milestoneCode: null };
  }
  const match = /^([ÉEI])?([+-]\d{1,4})?$/.exec(typed);
  if (!match || !typed) return null;
  const from: Anchor = match[1] ? (match[1] === LETTERS.DEPARTURE ? "DEPARTURE" : "ARRIVAL") : anchor;
  if (!(from === "ARRIVAL" ? timeline.arrivalAnchor : timeline.departureAnchor)) return null;
  return { anchor: from, offsetMinutes: Number(match[2] ?? 0), milestoneCode: null };
}

/** The end as shown, in one of the two forms. */
export function formatEnd(timeline: Timeline, end: SourceEnd, form: TimeForm): string {
  const time = plannedEndAt(timeline, { ...end, milestoneId: end.milestoneCode });
  return form === "relative" ? formatRelative(end.anchor, toOffset(time, anchorTime(timeline, end.anchor))) : formatClock(time);
}

/** Both ends; an end set by a milestone is marked. */
export function formatSpan(timeline: Timeline, segment: SourceSegment, form: TimeForm): string {
  const side = (key: "start" | "end") => (segment[key].milestoneCode ? "🔗" : "") + formatEnd(timeline, segment[key], form);
  return `${side("start")} → ${side("end")}`;
}

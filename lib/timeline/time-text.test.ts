import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS } from "@/lib/demo-template";
import { BOTH_PARTS, type FlightKind } from "@/lib/turnaround";
import { sampleTimeline } from "./edit";
import { formatClock, formatEnd, formatRelative, formatSpan, parseClock, parseEnd } from "./time-text";

// docs/tervek/feladat-idovonal.md, "Szakaszok": relative or absolute time.

const at = (clock: string, kind: FlightKind = "TURNAROUND", ground = 25) =>
  sampleTimeline({ parts: BOTH_PARTS, milestones: [] }, DEFAULT_TEMPLATE_PARAMS, kind, parseClock(clock)!, ground);
const end = (anchor: "ARRIVAL" | "DEPARTURE", offsetMinutes: number) => ({ anchor, offsetMinutes, milestoneCode: null });

describe("the time of an end as text", () => {
  it("is read from the anchor", () => {
    const timeline = at("12:00");
    expect(parseEnd("É+10", "DEPARTURE", timeline)).toEqual(end("ARRIVAL", 10));
    expect(parseEnd(" i − 5 ", "ARRIVAL", timeline)).toEqual(end("DEPARTURE", -5));
    expect(parseEnd("e-20", "DEPARTURE", timeline)).toEqual(end("ARRIVAL", -20));
    expect(parseEnd("I", "ARRIVAL", timeline)).toEqual(end("DEPARTURE", 0));
    expect(parseEnd("+7", "DEPARTURE", timeline)).toEqual(end("DEPARTURE", 7));
  });

  it("is read from the clock of the sample flight", () => {
    const timeline = at("12:00");
    expect(parseEnd("11:40", "ARRIVAL", timeline)).toEqual(end("ARRIVAL", -20));
    expect(parseEnd("12.30", "DEPARTURE", timeline)).toEqual(end("DEPARTURE", 5));
  });

  it("goes over midnight both ways", () => {
    expect(parseEnd("00:10", "ARRIVAL", at("23:50"))).toEqual(end("ARRIVAL", 20));
    expect(parseEnd("23:50", "ARRIVAL", at("00:05"))).toEqual(end("ARRIVAL", -15));
    expect(formatClock(at("23:50").departureAnchor!)).toBe("00:15");
  });

  it("is refused when it is neither, or the flight has no such anchor", () => {
    const timeline = at("12:00");
    for (const text of ["", "10", "25:00", "12:60", "X+5", "É+", "É+1,5"]) expect(parseEnd(text, "ARRIVAL", timeline), text).toBeNull();
    expect(parseEnd("I+5", "ARRIVAL", at("12:00", "ARRIVAL_ONLY"))).toBeNull();
    expect(parseEnd("É+5", "DEPARTURE", at("12:00", "DEPARTURE_ONLY"))).toBeNull();
  });

  it("is that of its milestone when it is linked", () => {
    const ata = { id: "ATA", code: "ATA", order: 1, name: "ATA", anchor: "ARRIVAL" as const, offsetMinutes: 0, required: true, part: "ARRIVAL_PART" as const };
    const timeline = sampleTimeline({ parts: BOTH_PARTS, milestones: [ata] }, DEFAULT_TEMPLATE_PARAMS, "TURNAROUND", parseClock("12:00")!, 25);
    const segment = { id: "a", case: "TURNAROUND" as const, parentId: null, order: 1, name: "a", color: null, start: { ...end("ARRIVAL", 7), milestoneCode: "ATA" }, end: end("DEPARTURE", 5) };
    expect(formatSpan(timeline, segment, "relative")).toBe("🔗É → I+5");
    expect(formatSpan(timeline, segment, "clock")).toBe("🔗12:00 → 12:30");
  });

  it("is shown in both forms, and reads back the same", () => {
    const timeline = at("12:00");
    expect(formatRelative("ARRIVAL", 0)).toBe("É");
    expect(formatEnd(timeline, end("DEPARTURE", -5), "relative")).toBe("I−5");
    expect(formatEnd(timeline, end("DEPARTURE", -5), "clock")).toBe("12:20");
    for (const form of ["relative", "clock"] as const) expect(parseEnd(formatEnd(timeline, end("DEPARTURE", 17), form), "DEPARTURE", timeline)).toEqual(end("DEPARTURE", 17));
  });
});

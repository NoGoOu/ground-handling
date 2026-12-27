import { describe, expect, it } from "vitest";
import { addMinutes } from "@/lib/turnaround";
import { actualBar, isRunning, windowRange, withoutRecords } from "./display";
import type { PlannedSegment } from "./segments";

const zero = new Date("2026-10-01T10:00:00Z");
const at = (minutes: number) => addMinutes(zero, minutes);
const segment = (more: Partial<PlannedSegment> = {}): PlannedSegment => ({
  id: "s",
  name: "beszállítás",
  color: null,
  start: at(10),
  end: at(20),
  fixedStart: false,
  fixedEnd: false,
  reversed: false,
  outside: false,
  endLinked: true,
  actualStart: null,
  actualEnd: null,
  parts: [],
  ...more,
});

describe("the recorded bar of a segment", () => {
  it("goes from the start to the end", () => {
    expect(actualBar(segment({ actualStart: at(12), actualEnd: at(23) }), at(60), false)).toEqual({ start: at(12), end: at(23) });
    expect(actualBar(segment(), at(60), false)).toBeNull();
  });

  it("grows until its end is recorded, but not on a completed task", () => {
    const started = segment({ actualStart: at(12) });
    expect(actualBar(started, at(15), false)).toEqual({ start: at(12), end: at(15) });
    expect(isRunning(started, false)).toBe(true);
    expect(actualBar(started, at(15), true)).toEqual({ start: at(12), end: at(12) });
    expect(isRunning(started, true)).toBe(false);
  });

  it("is a mark when the other end has no milestone or no record", () => {
    expect(actualBar(segment({ actualStart: at(12), endLinked: false }), at(15), false)).toEqual({ start: at(12), end: at(12) });
    expect(actualBar(segment({ actualEnd: at(23) }), at(30), false)).toEqual({ start: at(23), end: at(23) });
  });

  it("never runs backwards", () => {
    expect(actualBar(segment({ actualStart: at(12), actualEnd: at(8) }), at(60), false)).toEqual({ start: at(12), end: at(12) });
    expect(actualBar(segment({ actualStart: at(12) }), at(5), false)).toEqual({ start: at(12), end: at(12) });
  });
});

describe("the plan alone", () => {
  it("has no recorded time, in the parts either", () => {
    const recorded = segment({ actualStart: at(12), actualEnd: at(23), parts: [segment({ id: "p", actualStart: at(13) })] });
    const [{ segments }] = withoutRecords([{ window: { part: "WHOLE", start: at(-20), end: at(45) }, segments: [recorded] }]);
    expect(segments).toEqual([segment({ parts: [segment({ id: "p" })] })]);
  });
});

describe("what the view covers", () => {
  const window = { part: "WHOLE" as const, start: at(-20), end: at(45) };

  it("is the window with a margin", () => {
    expect(windowRange({ window, segments: [segment()] })).toEqual({ start: at(-25), end: at(50) });
  });

  it("reaches out to a recorded time, also of a part", () => {
    const late = segment({ parts: [segment({ id: "p", actualEnd: at(60) })] });
    expect(windowRange({ window, segments: [late] })).toEqual({ start: at(-25), end: at(65) });
  });
});

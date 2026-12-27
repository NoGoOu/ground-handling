import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES } from "@/lib/demo-template";
import { addMinutes, BOTH_PARTS, diffMinutes, type MilestoneDef } from "@/lib/turnaround";
import {
  addSegment,
  arranged,
  casesOf,
  commit,
  endAt,
  endTime,
  firstFree,
  historyOf,
  HISTORY_STEPS,
  limitDrag,
  moveEdge,
  moveSegment,
  redo,
  removeSegment,
  resizeSegment,
  sameDraft,
  sampleTimeline,
  setEnd,
  splitGroundMinutes,
  toDefs,
  undo,
} from "./edit";
import { planSegments } from "./segments";
import type { SourceEnd, SourceSegment } from "./source";
import { starterSource } from "./source";
import { starterSegments } from "./starter";

// docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)", on Ryanair's windows (20/25/60/20).

const milestones: MilestoneDef[] = DEMO_MILESTONES.map((m) => ({ ...m, id: m.code }));
const frame = { parts: BOTH_PARTS, milestones };
const params = DEFAULT_TEMPLATE_PARAMS;
const noon = new Date(12 * 60 * 60_000);
const sample = (ground = 25) => sampleTimeline(frame, params, "TURNAROUND", noon, ground);
const ryanair = starterSource(starterSegments("FR", BOTH_PARTS));

const arr = (offsetMinutes: number, milestoneCode: string | null = null): SourceEnd => ({ anchor: "ARRIVAL", offsetMinutes, milestoneCode });
const dep = (offsetMinutes: number, milestoneCode: string | null = null): SourceEnd => ({ anchor: "DEPARTURE", offsetMinutes, milestoneCode });
const segment = (id: string, start: SourceEnd, end: SourceEnd, more: Partial<SourceSegment> = {}): SourceSegment => ({
  id,
  case: "TURNAROUND",
  parentId: null,
  order: 1,
  name: id,
  color: null,
  start,
  end,
  ...more,
});
const of = (segments: SourceSegment[], id: string) => segments.find((s) => s.id === id)!;
const offsets = (s: SourceSegment) => [s.start.offsetMinutes, s.end.offsetMinutes];

describe("the sample flight", () => {
  it("splits in two from the ground time told", () => {
    const split = splitGroundMinutes(params);
    expect(split).toBe(25 + 60 + 60);
    expect(sample(split - 1).shape.windows.map((w) => w.part)).toEqual(["WHOLE"]);
    expect(sample(split).shape.windows.map((w) => w.part)).toEqual(["ARRIVAL_PART", "DEPARTURE_PART"]);
  });

  it("has the cases of its parts", () => {
    expect(casesOf(BOTH_PARTS)).toEqual(["TURNAROUND", "ARRIVAL_ONLY", "DEPARTURE_ONLY"]);
    expect(casesOf({ arrival: false, departure: true })).toEqual(["DEPARTURE_ONLY"]);
  });

  it("gives the segments their times", () => {
    const [{ segments }] = planSegments(sample(), toDefs(ryanair));
    expect(segments).toHaveLength(10);
    expect(diffMinutes(segments[0].start, noon)).toBe(-20);
    expect(diffMinutes(segments[9].end, noon)).toBe(45);
  });
});

describe("moving", () => {
  const boarding = segment("a", arr(10), dep(0));

  it("shifts both ends, each from its own anchor", () => {
    expect(offsets(moveSegment([boarding], "a", 3)[0])).toEqual([13, 3]);
  });

  it("takes the parts along, and leaves the others", () => {
    const part = segment("p", arr(11), arr(12), { parentId: "a" });
    const other = segment("b", arr(0), arr(5));
    const moved = moveSegment([boarding, part, other], "a", -2);
    expect(offsets(of(moved, "p"))).toEqual([9, 10]);
    expect(of(moved, "b")).toEqual(other);
  });

  it("does not take a segment whose end is a milestone", () => {
    const linked = segment("a", arr(10, "FIRST_PAX_IN"), dep(0));
    expect(moveSegment([linked], "a", 3)).toEqual([linked]);
  });

  it("changes one end when resized; the parts stay", () => {
    const part = segment("p", arr(11), arr(12), { parentId: "a" });
    const resized = resizeSegment([boarding, part], "a", "end", -4);
    expect(offsets(of(resized, "a"))).toEqual([10, -4]);
    expect(of(resized, "p")).toEqual(part);
  });

  it("leaves the draft it started from", () => {
    const before = [boarding];
    moveSegment(before, "a", 3);
    expect(offsets(before[0])).toEqual([10, 0]);
  });
});

describe("the limits of a drag", () => {
  const timeline = sample();
  const [window] = timeline.shape.windows;
  const limit = (s: SourceSegment, grip: "start" | "end" | "body", minutes: number) => limitDrag(timeline, window, s, grip, minutes);

  it("are the edges of the window for the body", () => {
    const first = segment("a", arr(-15), arr(-5));
    expect(limit(first, "body", -30)).toBe(-5);
    expect(limit(first, "body", 100)).toBe(50);
    expect(limit(first, "body", 2.6)).toBe(3);
  });

  it("are the window and the other end for an end", () => {
    const s = segment("a", arr(0), arr(10));
    expect(limit(s, "start", 50)).toBe(9);
    expect(limit(s, "start", -50)).toBe(-20);
    expect(limit(s, "end", -50)).toBe(-9);
    expect(limit(s, "end", 50)).toBe(35);
  });

  it("let one outside come back, but not go further", () => {
    const out = segment("a", arr(-30), arr(-22));
    expect(limit(out, "body", -5)).toBe(0);
    expect(limit(out, "body", 12)).toBe(12);
  });
});

describe("the edges of the windows", () => {
  it("are the four values", () => {
    expect(moveEdge(params, "WHOLE", "start", -5).beforeArrivalMinutes).toBe(25);
    expect(moveEdge(params, "ARRIVAL_PART", "end", 5).afterArrivalMinutes).toBe(30);
    expect(moveEdge(params, "DEPARTURE_PART", "start", 10).beforeDepartureMinutes).toBe(50);
    expect(moveEdge(params, "WHOLE", "end", -5).afterDepartureMinutes).toBe(15);
  });

  it("do not go past the anchor", () => {
    expect(moveEdge(params, "WHOLE", "start", 90).beforeArrivalMinutes).toBe(0);
  });
});

describe("adding", () => {
  const timeline = sample();
  const [window] = timeline.shape.windows;
  const add = (segments: SourceSegment[], at: Date) => addSegment(segments, { kind: "TURNAROUND", timeline, window, at, name: "Takarítás", color: "#99f6e4" });

  it("counts from the arrival, and from the departure after it", () => {
    const first = add([], addMinutes(noon, 3));
    expect(of(first.segments, first.id)).toMatchObject({ case: "TURNAROUND", parentId: null, start: arr(3), end: arr(13), color: "#99f6e4" });
    const second = add([], addMinutes(noon, 30));
    expect(of(second.segments, second.id)).toMatchObject({ start: dep(5), end: dep(15) });
  });

  it("stays inside the window", () => {
    const { id, segments } = add([], addMinutes(window.end, 5));
    expect(offsets(of(segments, id))).toEqual([10, 20]);
  });

  it("gets an id nobody has", () => {
    const { id, segments } = add(ryanair, noon);
    expect(id).toBe("TURNAROUND-11");
    expect(new Set(segments.map((s) => s.id)).size).toBe(ryanair.length + 1);
  });

  it("goes to the first free time, or to the start of a full window", () => {
    expect(firstFree(timeline, window, [segment("a", arr(-20), arr(-5)), segment("b", arr(-8), arr(2)), segment("c", arr(9), arr(12))])).toEqual(addMinutes(noon, 2));
    expect(firstFree(timeline, window, ryanair.filter((s) => s.case === "TURNAROUND"))).toEqual(window.start);
  });
});

describe("the other edits", () => {
  it("removing takes the parts too", () => {
    const rest = removeSegment([segment("a", arr(0), arr(10)), segment("p", arr(1), arr(2), { parentId: "a" }), segment("b", arr(0), arr(5))], "a");
    expect(rest.map((s) => s.id)).toEqual(["b"]);
  });

  it("another anchor keeps the time on the sample flight", () => {
    const s = segment("a", arr(10), arr(25));
    const [changed] = setEnd([s], "a", "end", endAt(sample(), "DEPARTURE", endTime(sample(), s.end)));
    expect(changed.end).toEqual(dep(0));
  });

  it("the rows follow the clock, the parts under their own", () => {
    const { segments } = arranged(frame, {
      params,
      segments: [
        segment("late", dep(0), dep(5), { order: 1 }),
        segment("p2", dep(2), dep(3), { parentId: "late", order: 1 }),
        segment("p1", dep(0), dep(1), { parentId: "late", order: 2 }),
        segment("early", arr(0), arr(5), { order: 2 }),
      ],
    });
    expect(segments.map((s) => [s.id, s.order])).toEqual([["early", 1], ["late", 2], ["p1", 1], ["p2", 2]]);
  });

  it("Ryanair's own segments are in order already", () => {
    expect(sameDraft(arranged(frame, { params, segments: ryanair }), { params, segments: ryanair })).toBe(true);
  });

  it("tells a changed draft from the same one", () => {
    expect(sameDraft({ params, segments: ryanair }, { params, segments: [...ryanair].reverse() })).toBe(true);
    expect(sameDraft({ params, segments: ryanair }, { params, segments: moveSegment(ryanair, "TURNAROUND-1", 1) })).toBe(false);
    expect(sameDraft({ params, segments: [] }, { params: { ...params, minBreakMinutes: 61 }, segments: [] })).toBe(false);
  });
});

describe("undo", () => {
  it("goes back and forth, and a new edit drops what was undone", () => {
    const two = commit(commit(historyOf("a"), "b"), "c");
    const back = undo(two);
    expect(back.present).toBe("b");
    expect(redo(back).present).toBe("c");
    expect(commit(back, "d")).toEqual({ past: ["a", "b"], present: "d", future: [] });
    expect(undo(undo(undo(two))).present).toBe("a");
    expect(redo(two)).toBe(two);
  });

  it("remembers a limited number of steps", () => {
    let history = historyOf(0);
    for (let i = 1; i <= HISTORY_STEPS + 5; i++) history = commit(history, i);
    expect(history.past).toHaveLength(HISTORY_STEPS);
  });
});

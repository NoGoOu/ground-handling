import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES } from "@/lib/demo-template";
import { addMinutes, BOTH_PARTS, diffMinutes, type MilestoneDef } from "@/lib/turnaround";
import {
  addPart,
  addSegment,
  arranged,
  casesOf,
  commit,
  copyCase,
  copyTo,
  endAt,
  endTime,
  firstFree,
  historyOf,
  knownLinks,
  HISTORY_STEPS,
  limitDrag,
  linkedEnd,
  milestonesOf,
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
  unlinkedEnd,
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

describe("the parts of a segment", () => {
  const parent = segment("a", arr(0), arr(10), { color: "#99f6e4" });

  it("are added inside it, one after the other", () => {
    const first = addPart([parent], sample(), parent, "Ajtónyitás");
    expect(of(first.segments, first.id)).toMatchObject({ parentId: "a", case: "TURNAROUND", start: arr(0), end: arr(5), color: "#99f6e4" });
    const second = addPart(first.segments, sample(), parent, "Lépcső");
    expect(of(second.segments, second.id)).toMatchObject({ parentId: "a", start: arr(5), end: arr(10) });
  });

  it("are added to one with no length too", () => {
    const flat = segment("a", arr(5), arr(5));
    const { id, segments } = addPart([flat], sample(), flat, "Rész");
    expect(offsets(of(segments, id))).toEqual([5, 5]);
  });
});

describe("a link to a milestone", () => {
  const first = milestones.find((m) => m.code === "FIRST_PAX_IN")!;

  it("is offered for the milestones of the case", () => {
    expect(milestonesOf(frame, "ARRIVAL_ONLY").map((m) => m.code)).toEqual(["ATA", "FRONT_DOOR_OPEN", "BACK_DOOR_OPEN", "FIRST_PAX_OUT", "LAST_PAX_OUT"]);
    expect(milestonesOf(frame, "TURNAROUND")).toHaveLength(10);
  });

  it("puts the end at the milestone's time, and leaves it there when it is taken off", () => {
    const linked = linkedEnd("TURNAROUND", first);
    expect(linked).toEqual(dep(-30, "FIRST_PAX_IN"));
    // On a quick turnaround the milestone waits for the one before it (time rule 3).
    const time = endTime(sample(), linked);
    expect(time).toEqual(addMinutes(noon, 10));
    expect(unlinkedEnd("TURNAROUND", sample(), linked)).toEqual(dep(-15));
  });

  it("counts from the anchor its case has", () => {
    expect(linkedEnd("ARRIVAL_ONLY", { ...first, offsetMinutes: 3 }).anchor).toBe("ARRIVAL");
  });

  it("is a plain time when the set has no such milestone", () => {
    const s = segment("a", arr(3, "NO_SUCH"), dep(0, "ATD"));
    expect(knownLinks(frame, [s])[0]).toMatchObject({ start: arr(3), end: dep(0, "ATD") });
  });
});

describe("taking over the segments of another case", () => {
  const before = [
    segment("boarding", arr(10), dep(0, "ATD")),
    segment("p", arr(12), arr(14), { parentId: "boarding" }),
    segment("push", dep(0), dep(5), { order: 2 }),
    segment("old", arr(0), arr(5), { case: "ARRIVAL_ONLY" }),
    segment("other", dep(0), dep(5), { case: "DEPARTURE_ONLY" }),
  ];

  it("replaces its own, on the anchor it has, without what is out of the window", () => {
    const { segments } = copyCase(frame, { params, segments: before }, "TURNAROUND", "ARRIVAL_ONLY");
    const own = segments.filter((s) => s.case === "ARRIVAL_ONLY");
    expect(own.map((s) => [s.name, s.start, s.end])).toEqual([
      ["boarding", arr(10), arr(25)],
      ["p", arr(12), arr(14)],
    ]);
    expect(own[1].parentId).toBe(own[0].id);
    expect(segments.filter((s) => s.case !== "ARRIVAL_ONLY")).toEqual(before.filter((s) => s.case !== "ARRIVAL_ONLY"));
    expect(new Set(segments.map((s) => s.id)).size).toBe(segments.length);
  });

  it("keeps a link to a milestone the case has", () => {
    const { segments } = copyCase(frame, { params, segments: before }, "TURNAROUND", "DEPARTURE_ONLY");
    expect(segments.filter((s) => s.case === "DEPARTURE_ONLY").map((s) => [s.name, s.start, s.end])).toEqual([
      ["boarding", dep(-15), dep(0, "ATD")],
      ["push", dep(0), dep(5)],
      ["p", dep(-13), dep(-11)],
    ]);
  });
});

describe("copying to another airline", () => {
  const source = { frame, draft: { params, segments: [segment("a", arr(0), arr(10, "LAST_PAX_OUT")), segment("b", dep(0), dep(5), { case: "DEPARTURE_ONLY" })] } };
  const others = { ...params, beforeArrivalMinutes: 5, minBreakMinutes: 15, minTurnaroundMinutes: 40 };
  const old = segment("old", arr(0), arr(5), { case: "ARRIVAL_ONLY" });
  const target = { frame: { parts: BOTH_PARTS, milestones: milestones.filter((m) => m.code === "ATA" || m.code === "ATD") }, draft: { params: others, segments: [old] } };

  it("replaces its segments, and drops the links it cannot keep", () => {
    const { params: kept, segments } = copyTo(source, target, false);
    expect(kept).toEqual(others);
    expect(segments.map((s) => [s.name, s.case, s.end])).toEqual([
      ["a", "TURNAROUND", arr(10)],
      ["b", "DEPARTURE_ONLY", dep(5)],
    ]);
  });

  it("takes only the four values of the windows, when asked", () => {
    expect(copyTo(source, target, true).params).toEqual({ ...others, beforeArrivalMinutes: 20 });
  });

  it("leaves the cases the source does not have", () => {
    const departures = { ...source, frame: { ...frame, parts: { arrival: false, departure: true } } };
    expect(copyTo(departures, target, false).segments.map((s) => s.name)).toEqual(["old", "b"]);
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

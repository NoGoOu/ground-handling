import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES } from "@/lib/demo-template";
import { buildTemplateSnapshot, parseTemplateSnapshot } from "@/lib/snapshot";
import { addMinutes, computeTimeline, diffMinutes, type Anchor, type FlightTimes, type MilestoneDef } from "@/lib/turnaround";
import { planSegments, toOffset, toSegmentDef, type SegmentDef, type SegmentEnd } from "./segments";

// docs/tervek/feladat-idovonal.md, "Szakaszok", with the Ryanair window values.

const milestones: MilestoneDef[] = DEMO_MILESTONES.map((m) => ({ ...m, id: m.code }));
const sta = new Date("2026-10-01T10:00:00Z");
const ground = (minutes: number): FlightTimes => ({ sta, std: addMinutes(sta, minutes) });

const end = (anchor: Anchor, offsetMinutes: number, milestoneId: string | null = null): SegmentEnd => ({ anchor, offsetMinutes, milestoneId });
let order = 0;
const segment = (name: string, start: SegmentEnd, stop: SegmentEnd, more: Partial<SegmentDef> = {}): SegmentDef => ({
  id: name,
  case: "TURNAROUND",
  parentId: null,
  order: order++,
  name,
  color: null,
  start,
  end: stop,
  ...more,
});

function plan(flight: FlightTimes, segments: SegmentDef[], { recorded = {} }: { recorded?: Record<string, Date> } = {}) {
  const timeline = computeTimeline({ flight, params: DEFAULT_TEMPLATE_PARAMS, milestones, recorded: new Map(Object.entries(recorded)) });
  return planSegments(timeline, segments);
}
/** Start and end in minutes from STA. */
const minutes = (s: { start: Date; end: Date }) => [diffMinutes(s.start, sta), diffMinutes(s.end, sta)];

const travel = segment("kiutazás", end("ARRIVAL", -20), end("ARRIVAL", -5));
const boarding = segment("beszállítás", end("ARRIVAL", 12), end("DEPARTURE", -5));

describe("the times of the segments", () => {
  it("count from their anchors, and stretch with the ground time between the two", () => {
    const of = (flight: FlightTimes) => plan(flight, [travel, boarding])[0].segments.map(minutes);
    expect(of(ground(25))).toEqual([[-20, -5], [12, 20]]);
    expect(of(ground(60))).toEqual([[-20, -5], [12, 55]]);
  });

  it("follow a late flight", () => {
    const [{ segments }] = plan({ ...ground(60), eta: addMinutes(sta, 50) }, [travel, boarding]);
    // The departure anchor is now arrival + 25 (time rule 2).
    expect(segments.map(minutes)).toEqual([[30, 45], [62, 70]]);
  });

  it("may overlap and leave gaps", () => {
    const [{ segments }] = plan(ground(25), [segment("tankolás", end("ARRIVAL", 5), end("ARRIVAL", 18), { order: 0 }), boarding, segment("papírmunka", end("DEPARTURE", 10), end("DEPARTURE", 20))]);
    expect(segments.map(minutes)).toEqual([[5, 18], [12, 20], [35, 45]]);
    expect(segments.some((s) => s.outside || s.reversed)).toBe(false);
  });

  it("stay at the start with no length when the ground time is too short", () => {
    const long = segment("takarítás", end("ARRIVAL", 15), end("DEPARTURE", -20));
    const [{ segments }] = plan(ground(25), [long]);
    expect(minutes(segments[0])).toEqual([15, 15]);
    expect(segments[0].reversed).toBe(true);
    expect(plan(ground(60), [long])[0].segments[0].reversed).toBe(false);
  });

  it("are cut at the edge of the window, and say so", () => {
    const early = segment("előkészület", end("DEPARTURE", -60), end("DEPARTURE", -10));
    const [{ segments }] = plan(ground(25), [early]);
    expect(minutes(segments[0])).toEqual([-20, 15]);
    expect(segments[0].outside).toBe(true);
  });
});

describe("the case", () => {
  const all = [
    travel,
    segment("érkezés", end("ARRIVAL", -20), end("ARRIVAL", 25), { case: "ARRIVAL_ONLY" }),
    segment("indulás", end("DEPARTURE", -60), end("DEPARTURE", 20), { case: "DEPARTURE_ONLY" }),
  ];
  const names = (flight: FlightTimes) => plan(flight, all).map((w) => [w.window.part, ...w.segments.map((s) => s.name)]);

  it("is the window's: a long turnaround has the arrival's and the departure's segments", () => {
    expect(names(ground(144))).toEqual([["WHOLE", "kiutazás"]]);
    expect(names(ground(145))).toEqual([["ARRIVAL_PART", "érkezés"], ["DEPARTURE_PART", "indulás"]]);
    expect(names({ sta, std: null })).toEqual([["ARRIVAL_PART", "érkezés"]]);
    expect(names({ sta: null, std: sta })).toEqual([["DEPARTURE_PART", "indulás"]]);
    expect(names({ ...ground(25), arrivalCancelled: true, departureCancelled: true })).toEqual([]);
  });
});

describe("a segment linked to milestones", () => {
  const linked = segment("beszállítás", end("DEPARTURE", -1, "FIRST_PAX_IN"), end("DEPARTURE", -1, "LAST_PAX_IN"));

  it("has their planned times, and the records as the actual ones", () => {
    const [{ segments }] = plan(ground(60), [linked], { recorded: { FIRST_PAX_IN: addMinutes(sta, 33) } });
    expect(minutes(segments[0])).toEqual([30, 55]);
    expect(segments[0].actualStart).toEqual(addMinutes(sta, 33));
    expect(segments[0].actualEnd).toBeNull();
  });

  it("may keep a time of its own on one flight, with the same records", () => {
    const own = { ...linked, start: { ...linked.start, offsetMinutes: -40, own: true } };
    const [{ segments }] = plan(ground(60), [own], { recorded: { FIRST_PAX_IN: addMinutes(sta, 33) } });
    expect(minutes(segments[0])).toEqual([20, 55]);
    expect(segments[0].actualStart).toEqual(addMinutes(sta, 33));
  });

  it("falls back to its own offset when the milestone is not there", () => {
    const gone = segment("beszállítás", end("DEPARTURE", -20, "DELETED"), end("DEPARTURE", -5));
    const [{ segments }] = plan(ground(60), [gone]);
    expect(minutes(segments[0])).toEqual([40, 55]);
    expect(segments[0].actualStart).toBeNull();
  });
});

describe("a time set by the clock", () => {
  it("does not move with a late flight, while the other end does", () => {
    const fixed = { ...boarding, start: { ...boarding.start, fixedAt: addMinutes(sta, 40).toISOString() } };
    const onTime = plan(ground(60), [fixed])[0].segments[0];
    expect(minutes(onTime)).toEqual([40, 55]);
    expect([onTime.fixedStart, onTime.fixedEnd]).toEqual([true, false]);
    const late = plan({ ...ground(60), etd: addMinutes(sta, 90) }, [fixed])[0].segments[0];
    expect(minutes(late)).toEqual([40, 85]);
  });

  it("is not cut by the window the flight's delay moved away", () => {
    const at = (minutes: number) => ({ ...end("ARRIVAL", minutes), fixedAt: addMinutes(sta, minutes).toISOString() });
    const [{ segments }] = plan({ ...ground(60), eta: addMinutes(sta, 90) }, [{ ...travel, start: at(-20), end: at(-5) }]);
    expect(minutes(segments[0])).toEqual([-20, -5]);
    expect(segments[0].outside).toBe(true);
  });

  it("holds the segment when the flight's delay takes the start past it", () => {
    const fixed = { ...boarding, end: { ...boarding.end, fixedAt: addMinutes(sta, 50).toISOString() } };
    const [{ segments }] = plan({ ...ground(60), eta: addMinutes(sta, 45) }, [fixed]);
    expect(minutes(segments[0])).toEqual([50, 50]);
    expect(segments[0].reversed).toBe(true);
  });

  it("becomes an offset in the template", () => {
    expect(toOffset(new Date("2026-10-01T09:40:00Z"), sta)).toBe(-20);
  });
});

describe("the parts of a segment", () => {
  it("are listed under it, in order, one level deep", () => {
    const part = (name: string, from: number, to: number, parentId: string, at: number) =>
      segment(name, end("ARRIVAL", from), end("ARRIVAL", to), { parentId, order: at });
    const [{ segments }] = plan(ground(25), [part("b", -10, -5, "kiutazás", 2), part("a", -20, -10, "kiutazás", 1), part("c", -20, -15, "a", 3), travel]);
    expect(segments.map((s) => s.name)).toEqual(["kiutazás"]);
    expect(segments[0].parts.map((s) => [s.name, ...minutes(s), s.parts.length])).toEqual([["a", -20, -10, 0], ["b", -10, -5, 0]]);
  });
});

describe("the segments of a completed task", () => {
  it("are in its snapshot", () => {
    const row = { id: "s1", case: "TURNAROUND" as const, parentId: null, order: 1, name: "kiutazás", color: "#0ea5e9", startAnchor: "ARRIVAL" as const, startOffsetMinutes: -20, startMilestoneId: null, endAnchor: "ARRIVAL" as const, endOffsetMinutes: 0, endMilestoneId: "ATA" };
    const fixed = { ...toSegmentDef({ ...row, id: "s2" }), start: { ...end("ARRIVAL", -20, "ATA"), own: true }, end: { ...end("ARRIVAL", 0), fixedAt: sta.toISOString() } };
    const segments = [toSegmentDef(row), fixed];
    expect(segments[0].end).toEqual(end("ARRIVAL", 0, "ATA"));
    const snapshot = buildTemplateSnapshot({ ...DEFAULT_TEMPLATE_PARAMS, milestones, segments });
    expect(parseTemplateSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
  });
});

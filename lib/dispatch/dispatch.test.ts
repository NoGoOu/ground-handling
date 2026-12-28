import { describe, expect, it } from "vitest";
import { DEFAULT_PLANNING_SETTINGS } from "@/lib/planning/settings";
import { parseLocalDateTime } from "@/lib/time";
import { dayCoverage, loadLevel, usefulMinutes, type Duty } from "./coverage";
import { dispatchDayOf, dispatchRange } from "./day";
import { dispatch, type DispatchInput, type DispatchWindow } from "./dispatch";

// Invented people and flights, on one invented day.
const at = (time: string, day = "2027-03-10") => parseLocalDateTime(`${day}T${time}`)!;
const settings = DEFAULT_PLANNING_SETTINGS;

function window(id: string, from: string, to: string, more: Partial<DispatchWindow> = {}): DispatchWindow {
  return {
    id, taskId: id, flightId: `flight-${id}`, part: "WHOLE", start: at(from), end: at(to),
    adHoc: false, agentId: null, locked: false, started: false, held: false, surplus: false, balanced: false, requires: [], prefers: [],
    ...more,
  };
}
function duty(agentId: string, from: string, to: string, more: Partial<Duty> = {}): Duty {
  const [start, end] = [at(from), more.end ?? at(to)];
  const segment = { start, end, operative: true, createBlock: false, travelBeforeMinutes: 0, travelAfterMinutes: 0 };
  return { id: `duty-${agentId}`, agentId, day: "2027-03-10", start, end, segments: [segment], ...more };
}
const block = (from: string, to: string, travel = 0) => ({
  start: at(from), end: at(to), operative: false, createBlock: true, travelBeforeMinutes: travel, travelAfterMinutes: travel,
});

function run(windows: DispatchWindow[], duties: Duty[], more: Partial<DispatchInput> = {}) {
  const agents = [...new Set(duties.map((d) => d.agentId))].map((id) => ({ id, name: id }));
  const input: DispatchInput = { now: at("03:00"), mode: "DAILY", windows, practice: [], duties, agents, qualified: () => true, settings, ...more };
  const result = dispatch(input);
  const owner = Object.fromEntries(windows.map((w) => [w.id, w.agentId]));
  for (const change of result.changes) owner[change.windowId] = change.to;
  return { ...result, owner, reasonOf: (id: string) => result.changes.find((c) => c.windowId === id)?.reason };
}
const round = (time: string): Partial<DispatchInput> => ({ mode: "ROUND", now: at(time) });

describe("the day of the dispatcher", () => {
  it("runs from 03:00 to 03:00, also when the clock changes", () => {
    expect(dispatchDayOf(at("02:59"))).toBe("2027-03-09");
    expect(dispatchDayOf(at("03:00"))).toBe("2027-03-10");
    const hours = (day: string) => (dispatchRange(day).end.getTime() - dispatchRange(day).start.getTime()) / 3_600_000;
    expect([hours("2027-03-10"), hours("2027-03-27"), hours("2027-10-30")]).toEqual([24, 23, 25]);
  });
});

describe("candidates", () => {
  it("are on shift for the whole window", () => {
    expect(run([window("a", "05:30", "06:30")], [duty("anna", "06:00", "14:00")]).open).toEqual([{ windowId: "a", reason: "NO_CANDIDATE" }]);
    expect(run([window("a", "06:00", "07:00")], [duty("anna", "06:00", "14:00")]).owner).toEqual({ a: "anna" });
  });

  it("are not in a block, with its travel", () => {
    const training = duty("anna", "06:00", "14:00");
    training.segments = [...training.segments, block("09:00", "10:00", 20)];
    expect(run([window("a", "10:10", "11:00")], [training]).owner).toEqual({ a: null });
    expect(run([window("a", "10:20", "11:00")], [training]).owner).toEqual({ a: "anna" });
  });

  it("have no overlapping window; touching ones are fine", () => {
    const windows = [window("a", "06:00", "07:00"), window("b", "07:00", "08:00"), window("c", "07:30", "08:30")];
    expect(run(windows, [duty("anna", "06:00", "14:00")]).owner).toEqual({ a: "anna", b: "anna", c: null });
  });

  it("have the qualifications on the day the window starts", () => {
    const night = duty("anna", "18:00", "", { end: at("06:00", "2027-03-11") });
    const asked: string[] = [];
    const qualified = (agentId: string, id: string, day: string) => {
      asked.push(day);
      return day === "2027-03-10";
    };
    const windows = [
      window("a", "23:00", "", { end: at("00:30", "2027-03-11"), requires: ["q"] }),
      { ...window("b", "01:00", "02:00", { requires: ["q"] }), start: at("01:00", "2027-03-11"), end: at("02:00", "2027-03-11") },
    ];
    expect(run(windows, [night], { qualified }).owner).toEqual({ a: "anna", b: null });
    expect(new Set(asked)).toEqual(new Set(["2027-03-10", "2027-03-11"]));
  });

  it("do not work another task of the flight, but may do both parts of one", () => {
    const same = [window("a", "06:00", "07:00", { flightId: "f" }), window("b", "09:00", "10:00", { flightId: "f" })];
    expect(run(same, [duty("anna", "06:00", "14:00")]).owner).toEqual({ a: "anna", b: null });
    const parts = [
      window("t:ARRIVAL_PART", "06:00", "07:00", { taskId: "t", flightId: "f", part: "ARRIVAL_PART" }),
      window("t:DEPARTURE_PART", "09:00", "10:00", { taskId: "t", flightId: "f", part: "DEPARTURE_PART" }),
    ];
    expect(Object.values(run(parts, [duty("anna", "06:00", "14:00")]).owner)).toEqual(["anna", "anna"]);
  });

  it("two places of an ad hoc task go to two people", () => {
    const places = [1, 2].map((n) => window(`p${n}`, "08:00", "09:00", { flightId: "store", adHoc: true }));
    expect(new Set(Object.values(run(places, [duty("anna", "06:00", "14:00"), duty("bela", "06:00", "14:00")]).owner))).toEqual(new Set(["anna", "bela"]));
  });

  it("keep room for the break", () => {
    // Without the last one, 11:40–12:00 is free: exactly the break, started in time.
    const busy = [window("a", "06:00", "11:40", { agentId: "anna", locked: true }), window("b", "12:00", "14:00", { agentId: "anna", locked: true })];
    expect(run([...busy, window("c", "11:40", "12:00")], [duty("anna", "06:00", "14:00")]).owner).toEqual({ a: "anna", b: "anna", c: null });
    // A shift of six hours needs none.
    expect(run([window("a", "06:00", "12:00")], [duty("anna", "06:00", "12:00")]).owner).toEqual({ a: "anna" });
  });

  it("a trainee's practice takes their time", () => {
    const practice = [{ id: "t:ojt", taskId: "t", flightId: "f", agentId: "anna", start: at("08:00"), end: at("09:00") }];
    expect(run([window("a", "08:30", "09:30")], [duty("anna", "06:00", "14:00")], { practice }).owner).toEqual({ a: null });
  });
});

describe("what it may not touch", () => {
  const duties = [duty("anna", "06:00", "14:00"), duty("bela", "06:00", "14:00")];
  // Both in conflict with one another on Anna's lane.
  const clash = (more: Partial<DispatchWindow>) => [window("a", "08:00", "09:00", { agentId: "anna", ...more }), window("b", "08:30", "09:30", { agentId: "anna", locked: true })];

  it("a window that has begun, is recorded on, locked or tied to its agent stays, even in conflict", () => {
    for (const more of [{ locked: true }, { started: true }, { held: true }]) {
      expect(run(clash(more), duties, round("07:00")).changes).toEqual([]);
    }
    expect(run(clash({}), duties, round("08:00")).changes).toEqual([]);
    expect(run(clash({}), duties, round("07:00")).owner).toEqual({ a: "bela", b: "anna" });
  });

  it("an empty window stays empty when locked, held or begun, and tells why", () => {
    const windows = [window("a", "08:00", "09:00", { locked: true }), window("b", "09:00", "10:00", { held: true }), window("c", "07:00", "08:00")];
    expect(run(windows, duties, round("07:30")).open).toEqual([
      { windowId: "c", reason: "STARTED" },
      { windowId: "a", reason: "LOCKED" },
      { windowId: "b", reason: "HELD" },
    ]);
  });

  it("an empty ad hoc task is given out also after its start, until its end", () => {
    const urgent = [window("a", "07:00", "08:00", { adHoc: true })];
    expect(run(urgent, duties, round("07:30")).owner).toEqual({ a: "anna" });
    expect(run(urgent, duties, round("08:00")).open).toEqual([{ windowId: "a", reason: "STARTED" }]);
  });

  it("its own assignment is withdrawn from a surplus task, a locked one is not", () => {
    const result = run([window("a", "08:00", "09:00", { agentId: "anna", surplus: true }), window("b", "09:00", "10:00", { agentId: "anna", surplus: true, locked: true })], duties, round("07:00"));
    expect(result.changes).toEqual([{ windowId: "a", from: "anna", to: null, reason: { kind: "SURPLUS" } }]);
    expect(result.open).toEqual([]);
  });

  it("the next day waits for its own daily run", () => {
    const next = { ...window("a", "03:00", "04:00"), start: at("03:00", "2027-03-11"), end: at("04:00", "2027-03-11") };
    const night = duty("anna", "18:00", "", { end: at("06:00", "2027-03-11") });
    expect(run([next], [night])).toMatchObject({ changes: [], open: [] });
    // At 03:00 the shift of the evening before still takes its share.
    expect(run([next], [night], { now: at("03:00", "2027-03-11") }).owner).toEqual({ a: null });
    expect(run([next], [night], { now: at("02:59", "2027-03-11") }).owner).toEqual({ a: null });
    const later = { ...next, start: at("03:30", "2027-03-11") };
    expect(run([later], [night], { now: at("03:00", "2027-03-11") }).owner).toEqual({ a: "anna" });
  });
});

describe("a swap for a window with no candidate", () => {
  // Only Anna may do "x", but she has "a", which Bela could do too.
  const duties = [duty("anna", "06:00", "14:00"), duty("bela", "06:00", "14:00")];
  const qualified = (agentId: string) => agentId === "anna";
  const windows = (a: Partial<DispatchWindow> = {}, x: Partial<DispatchWindow> = {}) => [window("a", "08:00", "09:00", { agentId: "anna", ...a }), window("x", "08:30", "09:30", { requires: ["q"], ...x })];

  it("moves one assignment, with its own reason", () => {
    const result = run(windows(), duties, { qualified, ...round("07:00") });
    expect(result.owner).toEqual({ a: "bela", x: "anna" });
    expect([result.reasonOf("a"), result.reasonOf("x")]).toEqual([{ kind: "SWAP", windowId: "x" }, { kind: "OPEN" }]);
    expect(result.open).toEqual([]);
    expect(run(windows(), duties, { qualified }).owner).toEqual({ a: "bela", x: "anna" });
  });

  it("not what is locked, tied or begun, nor what starts within 30 minutes", () => {
    const stays = { a: "anna", x: null };
    for (const more of [{ locked: true }, { held: true }, { started: true }]) expect(run(windows(more), duties, { qualified, ...round("07:00") }).owner).toEqual(stays);
    expect(run(windows(), duties, { qualified, ...round("07:31") }).owner).toEqual(stays);
    expect(run(windows(), duties, { qualified, ...round("07:30") }).owner).toEqual({ a: "bela", x: "anna" });
  });

  it("only when somebody else can take it at once: one step deep", () => {
    // Bela would have to give up "b" first, which Cili could take.
    const three = [...windows(), window("b", "08:15", "08:45", { agentId: "bela" })];
    const cili = duty("cili", "08:15", "08:45");
    const result = run(three, [...duties, cili], { qualified, ...round("07:00") });
    expect(result.changes).toEqual([]);
    expect(result.open).toEqual([{ windowId: "x", reason: "NO_CANDIDATE" }]);
  });

  it("a flight's task makes room for an ad hoc one only when somebody else takes it at once", () => {
    expect(run(windows({}, { adHoc: true }), duties, { qualified, ...round("07:00") }).owner).toEqual({ a: "bela", x: "anna" });
    expect(run(windows({}, { adHoc: true }), [duties[0]], { qualified, ...round("07:00") }).owner).toEqual({ a: "anna", x: null });
    expect(run(windows({ adHoc: true }, { adHoc: true }), duties, { qualified, ...round("07:00") }).owner).toEqual({ a: "bela", x: "anna" });
  });
});

describe("order and choice", () => {
  it("the one furthest behind the target gets it; then the name decides", () => {
    const duties = [duty("bela", "06:00", "12:00"), duty("anna", "06:00", "12:00")];
    expect(run([window("a", "06:00", "07:00")], duties).owner).toEqual({ a: "anna" });
    expect(run([window("a", "06:00", "07:00"), window("b", "08:00", "09:00")], duties).owner).toEqual({ a: "anna", b: "bela" });
    // Work done by hand counts too.
    expect(run([window("a", "06:00", "07:00", { agentId: "anna", locked: true }), window("b", "08:00", "09:00")], duties).owner.b).toBe("bela");
  });

  it("prefers who has the qualification that saves a further task", () => {
    const duties = [duty("anna", "06:00", "12:00"), duty("bela", "06:00", "12:00")];
    const qualified = (agentId: string) => agentId === "bela";
    const primary = window("b", "08:00", "09:00", { prefers: ["hds"] });
    expect(run([window("a", "06:00", "07:00", { agentId: "bela", locked: true }), primary], duties, { qualified }).owner.b).toBe("bela");
    // Balance does not undo it.
    const many = [primary, window("c", "09:00", "10:00", { prefers: ["hds"] }), window("d", "10:00", "11:00", { prefers: ["hds"] })];
    expect(Object.values(run(many, duties, { qualified }).owner)).toEqual(["bela", "bela", "bela"]);
    // Without anybody qualified it is still given out.
    expect(run([primary], duties, { qualified: () => false }).owner.b).toBe("anna");
  });

  it("gives the same result for the same day in any order", () => {
    const windows = Array.from({ length: 12 }, (_, i) => window(`w${i}`, `${String(6 + (i % 7)).padStart(2, "0")}:${i % 2 ? "00" : "20"}`, `${String(7 + (i % 7)).padStart(2, "0")}:10`));
    const duties = ["anna", "bela", "cili", "dora"].map((id, i) => duty(id, `0${5 + (i % 2)}:00`, `1${3 + (i % 2)}:00`));
    expect(run(windows.toReversed(), duties.toReversed()).owner).toEqual(run(windows, duties).owner);
  });
});

describe("stability during the day", () => {
  const duties = [duty("anna", "06:00", "14:00"), duty("bela", "06:00", "14:00")];

  it("leaves a good assignment where it is", () => {
    const windows = [window("a", "08:00", "09:00", { agentId: "anna" }), window("b", "10:00", "10:30", { agentId: "bela" })];
    expect(run(windows, duties, round("07:00")).changes).toEqual([]);
  });

  it("moves the later one of two that a delay made overlap", () => {
    const windows = [window("a", "08:00", "09:30", { agentId: "anna" }), window("b", "09:00", "10:00", { agentId: "anna" })];
    const result = run(windows, duties, round("07:00"));
    expect(result.owner).toEqual({ a: "anna", b: "bela" });
    expect(result.reasonOf("b")).toEqual({ kind: "CONFLICT", conflicts: ["OVERLAP"] });
  });

  it("clears an assignment that slid out of the shift and nobody else can take", () => {
    const result = run([window("a", "13:30", "14:30", { agentId: "anna" })], duties, round("07:00"));
    expect(result.changes).toEqual([{ windowId: "a", from: "anna", to: null, reason: { kind: "CONFLICT", conflicts: ["OUTSIDE_SHIFT"] } }]);
    expect(result.open).toEqual([{ windowId: "a", reason: "NO_CANDIDATE" }]);
  });

  it("moves the window of somebody who has lost the qualification or left", () => {
    const qualified = (agentId: string) => agentId === "bela";
    expect(run([window("a", "08:00", "09:00", { agentId: "anna", requires: ["q"] })], duties, { ...round("07:00"), qualified }).reasonOf("a")).toEqual({ kind: "CONFLICT", conflicts: ["QUALIFICATION"] });
    expect(run([window("a", "08:00", "09:00", { agentId: "gone" })], duties, round("07:00")).owner).toEqual({ a: "anna" });
  });
});

describe("coverage and balance", () => {
  const duties = [duty("anna", "06:00", "14:00"), duty("bela", "06:00", "14:00")];

  it("counts the useful time without the blocks and the break", () => {
    const training = duty("anna", "06:00", "14:00");
    training.segments = [{ ...training.segments[0], end: at("12:00") }, block("12:00", "14:00", 10)];
    expect(usefulMinutes(duties[0], settings)).toBe(460);
    expect(usefulMinutes(training, settings)).toBe(330);
    expect(usefulMinutes(duty("anna", "06:00", "16:00"), settings)).toBe(555);
  });

  it("counts overlapping windows once, only within the shift, and tells target and spread", () => {
    const work = [window("a", "05:30", "07:00", { agentId: "anna" }), window("b", "06:30", "07:32", { agentId: "anna" })].map((w) => ({ ...w, agentId: w.agentId! }));
    const coverage = dayCoverage(duties, work, 46, settings);
    expect(coverage.duties.map((d) => d.coveredMinutes)).toEqual([92, 0]);
    expect(coverage.target).toBeCloseTo((92 + 46) / 920);
    expect(coverage.spread).toBeCloseTo(20);
    expect(dayCoverage(duties, [], 5000, settings).target).toBe(1);
  });

  it("warns only above 90% and below 30%", () => {
    expect([null, 0.29, 0.3, 0.9, 0.91].map(loadLevel)).toEqual([null, "IDLE", null, null, "OVERLOADED"]);
  });

  it("covers a part-time and a full shift in the same share", () => {
    const people = [duty("anna", "06:00", "14:00"), duty("bela", "06:00", "10:00")];
    const windows = Array.from({ length: 12 }, (_, i) => window(`w${i}`, i < 8 ? `0${6 + (i >> 1)}:${i % 2 ? "30" : "00"}` : `${10 + ((i - 8) >> 1)}:${i % 2 ? "30" : "00"}`, i < 8 ? `0${6 + (i >> 1)}:${i % 2 ? "50" : "20"}` : `${10 + ((i - 8) >> 1)}:${i % 2 ? "50" : "20"}`));
    const { owner } = run(windows, people);
    const coverage = dayCoverage(people, windows.map((w) => ({ ...w, agentId: owner[w.id]! })), 0, settings);
    expect(coverage.duties.every((d) => d.ratio! > 0.25 && d.ratio! < 0.42)).toBe(true);
    expect(coverage.spread).toBeLessThan(10);
  });

  it("swaps in the daily run when a move alone does not help", () => {
    // By time Anna gets 60 + 60 minutes, Bela 100; then Bela is behind and gets 80:
    // 120 and 180. A move makes it worse, 100 against 60 is the swap that evens it out.
    const windows = [window("a", "06:00", "07:00"), window("b", "06:00", "07:40"), window("c", "08:00", "09:00"), window("d", "10:00", "11:20")];
    const { owner } = run(windows, duties);
    const coverage = dayCoverage(duties, windows.map((w) => ({ ...w, agentId: owner[w.id]! })), 0, settings);
    expect(coverage.spread).toBeLessThan(5);
  });

  it("during the day a difference below the limit moves nothing", () => {
    // 69 minutes are 15 points of 460.
    const windows = (end: string) => [window("a", "10:00", end, { agentId: "anna" }), window("b", "12:00", "12:10", { agentId: "anna" })];
    expect(run(windows("10:58"), duties, round("07:00")).changes).toEqual([]);
    const result = run(windows("10:59"), duties, round("07:00"));
    expect(result.owner).toEqual({ a: "anna", b: "bela" });
    expect(result.reasonOf("b")).toEqual({ kind: "BALANCE", before: 15, after: expect.closeTo(10.6522, 3) });
  });

  it("during the day a part moves for balance once, and not when it starts within half an hour", () => {
    const windows = (more: Partial<DispatchWindow>) => [window("a", "10:00", "11:00", { agentId: "anna", locked: true }), window("b", "12:00", "12:30", { agentId: "anna", ...more })];
    expect(run(windows({}), duties, round("11:30")).owner.b).toBe("bela");
    expect(run(windows({}), duties, round("11:31")).changes).toEqual([]);
    expect(run(windows({ balanced: true }), duties, round("07:00")).changes).toEqual([]);
  });

  it("a balancing move keeps to the rules of the candidates", () => {
    const windows = [window("a", "10:00", "12:00", { agentId: "anna", locked: true }), window("b", "12:00", "12:30", { agentId: "anna", requires: ["q"] })];
    expect(run(windows, duties, { ...round("07:00"), qualified: (agentId) => agentId === "anna" }).changes).toEqual([]);
  });
});

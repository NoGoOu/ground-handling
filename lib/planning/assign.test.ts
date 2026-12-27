import { describe, expect, it } from "vitest";
import { maxConcurrent, minimalPositions } from "@/lib/planning/assign";
import { planDay } from "@/lib/planning/balance";
import type { PlanWindow } from "@/lib/planning/input";
import { breaksOf, freeGaps, shiftOf, violations } from "@/lib/planning/position";
import { DEFAULT_PLANNING_SETTINGS, type PlanningSettings } from "@/lib/planning/settings";

// Step 1 of the algorithm and the rules of a position (docs/spec/tervezo.md, "Cél és algoritmus").

const DAY = Date.UTC(2026, 8, 24, 4, 0);
/** A window from minute `from` to minute `to` of the day. */
const w = (id: string, from: number, to: number): PlanWindow => ({
  id,
  taskId: id,
  part: "WHOLE",
  start: new Date(DAY + from * 60_000),
  end: new Date(DAY + to * 60_000),
});
const ids = (positions: PlanWindow[][]) => positions.map((p) => p.map((x) => x.id));

/** No rules at all: only the windows themselves count. */
const FREE: PlanningSettings = {
  minShiftMinutes: 0,
  maxShiftMinutes: 100_000,
  breakMinutes: 0,
  breakAfterMinutes: 100_000,
  extraBreakMinutes: 0,
  extraBreakAfterMinutes: 100_000,
  breakEarliestMinutes: 0,
  breakLatestMinutes: 100_000,
  restMinutes: 0,
  overlapMinutes: 0,
  extraPositions: 0,
};

/** Small deterministic generator (mulberry32), so the random cases repeat. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomDay(seed: number): PlanWindow[] {
  const next = random(seed);
  const count = 5 + Math.floor(next() * 60);
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor(next() * 1200);
    const length = [20, 45, 60, 75][Math.floor(next() * 4)];
    return w(`t${i}`, from, from + length);
  });
}

describe("without rules", () => {
  it("needs as many positions as windows run at once", () => {
    const windows = [w("a", 0, 45), w("b", 30, 75), w("c", 45, 90), w("d", 60, 100), w("e", 200, 245)];
    expect(maxConcurrent(windows)).toBe(3);
    expect(minimalPositions(windows, FREE)).toHaveLength(3);
  });

  it("does not count touching windows as overlapping", () => {
    const windows = [w("a", 0, 45), w("b", 45, 90), w("c", 90, 135)];
    expect(maxConcurrent(windows)).toBe(1);
    expect(ids(minimalPositions(windows, FREE))).toEqual([["a", "b", "c"]]);
  });

  it("reaches the largest overlap on 300 random days", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const windows = randomDay(seed);
      const positions = minimalPositions(windows, FREE);
      expect(positions.length, `seed ${seed}`).toBe(maxConcurrent(windows));
      expect(positions.flat()).toHaveLength(windows.length);
      for (const position of positions) expect(violations(position, FREE), `seed ${seed}`).toEqual([]);
    }
  });

  it("gives the same result for the same input, whatever its order", () => {
    const windows = randomDay(42);
    const again = [...windows].reverse();
    expect(ids(minimalPositions(again, FREE))).toEqual(ids(minimalPositions(windows, FREE)));
  });

  it("takes the position that got free last, then the lower number", () => {
    // a and b end at 45 and 60; c at 60 fits both and goes to b (the smaller gap).
    const windows = [w("a", 0, 45), w("b", 10, 60), w("c", 60, 100)];
    expect(ids(minimalPositions(windows, FREE))).toEqual([["a"], ["b", "c"]]);
  });
});

describe("rest between two tasks", () => {
  const windows = [w("a", 0, 45), w("b", 55, 100)];

  it("opens a new position when the gap is shorter than the rest", () => {
    expect(minimalPositions(windows, { ...FREE, restMinutes: 15 })).toHaveLength(2);
    expect(violations(windows, { ...FREE, restMinutes: 15 })).toEqual(["REST"]);
  });

  it("keeps one position when the gap is exactly the rest", () => {
    expect(minimalPositions(windows, { ...FREE, restMinutes: 10 })).toHaveLength(1);
  });
});

describe("allowed overlap", () => {
  const windows = [w("a", 0, 45), w("b", 35, 80)];

  it("lets two tasks overlap by at most the allowed minutes", () => {
    expect(minimalPositions(windows, FREE)).toHaveLength(2);
    expect(minimalPositions(windows, { ...FREE, overlapMinutes: 10 })).toHaveLength(1);
    expect(minimalPositions(windows, { ...FREE, overlapMinutes: 9 })).toHaveLength(2);
    expect(violations(windows, { ...FREE, overlapMinutes: 9 })).toEqual(["OVERLAP"]);
  });

  it("measures from the latest end, so a long task counts for every later one", () => {
    // b and c both start inside a: c overlaps a by 40 minutes, not b by 0.
    const nested = [w("a", 0, 100), w("b", 50, 60), w("c", 60, 70)];
    expect(violations(nested, { ...FREE, overlapMinutes: 50 })).toEqual([]);
    expect(violations(nested, { ...FREE, overlapMinutes: 39 })).toEqual(["OVERLAP"]);
  });
});

describe("shift length", () => {
  it("pushes a short shift out to the minimum", () => {
    const shift = shiftOf([w("a", 0, 45)], DEFAULT_PLANNING_SETTINGS)!;
    expect((shift.end.getTime() - shift.start.getTime()) / 60_000).toBe(240);
  });

  it("opens a new position rather than go over the maximum", () => {
    const windows = [w("a", 0, 45), w("b", 100, 145), w("c", 200, 245)];
    expect(ids(minimalPositions(windows, { ...FREE, maxShiftMinutes: 200 }))).toEqual([["a", "b"], ["c"]]);
    expect(violations(windows, { ...FREE, maxShiftMinutes: 200 })).toEqual(["MAX_SHIFT"]);
  });
});

describe("break", () => {
  const rules = { ...FREE, breakMinutes: 20, breakAfterMinutes: 360 };
  const gap = (from: number, to: number) => ({ start: w("x", from, to).start, end: w("x", from, to).end });

  it("is needed only above the threshold", () => {
    const sixHours = [w("a", 0, 180), w("b", 180, 360)];
    expect(violations(sixHours, rules)).toEqual([]);
    expect(breaksOf(sixHours, rules)).toEqual([]);
  });

  it("closes a position that would work past the threshold without a gap long enough", () => {
    const windows = [w("a", 0, 180), w("b", 190, 370)];
    expect(violations(windows, rules)).toEqual(["BREAK"]);
    expect(minimalPositions(windows, rules)).toHaveLength(2);
  });

  it("marks the gap nearest the middle of the shift as the break", () => {
    const windows = [w("a", 0, 100), w("b", 125, 200), w("c", 230, 300), w("d", 330, 400)];
    expect(violations(windows, rules)).toEqual([]);
    expect(minimalPositions(windows, rules)).toHaveLength(1);
    // Gaps: 100–125, 200–230, 300–330; the shift's middle is 200.
    expect(breaksOf(windows, rules)).toEqual([gap(200, 230)]);
  });

  it("counts the free end of a shift pushed out to its minimum", () => {
    const long = { ...rules, minShiftMinutes: 400 };
    const windows = [w("a", 0, 45)];
    expect(freeGaps(windows, long)).toEqual([{ start: w("x", 45, 400).start, end: w("x", 45, 400).end }]);
    expect(violations(windows, long)).toEqual([]);
  });
});

describe("the break of the labour code (docs/tervek/beosztas-keszito.md, \"Munkajogi keretek\")", () => {
  const law = { ...DEFAULT_PLANNING_SETTINGS, minShiftMinutes: 0 };
  const gap = (from: number, to: number) => ({ start: w("x", from, to).start, end: w("x", from, to).end });

  it("starts at the third hour at the earliest and at the sixth at the latest", () => {
    // 20 minutes exactly from 3:00, then one minute less.
    expect(breaksOf([w("a", 0, 100), w("b", 200, 480)], law)).toEqual([gap(100, 200)]);
    expect(breaksOf([w("a", 0, 100), w("b", 199, 480)], law)).toBeNull();
    // Starting at 6:00 is in time, a minute later is not.
    expect(breaksOf([w("a", 0, 360), w("b", 380, 480)], law)).toEqual([gap(360, 380)]);
    expect(breaksOf([w("a", 0, 361), w("b", 385, 480)], law)).toBeNull();
  });

  it("is longer above nine hours, in one piece or in two", () => {
    const nine = (from: number, to: number, end: number) => [w("a", 0, from), w("b", to, end)];
    expect(breaksOf(nine(240, 260, 540), law)).toEqual([gap(240, 260)]);
    expect(breaksOf(nine(240, 260, 541), law)).toBeNull();
    expect(breaksOf(nine(240, 284, 600), law)).toBeNull();
    expect(breaksOf(nine(240, 285, 600), law)).toEqual([gap(240, 285)]);
    expect(breaksOf([w("a", 0, 240), w("b", 260, 420), w("c", 445, 600)], law)).toEqual([gap(240, 260), gap(420, 445)]);
    expect(breaksOf([w("a", 0, 240), w("b", 260, 420), w("c", 444, 600)], law)).toBeNull();
  });

  it("the second piece is never before the first one", () => {
    expect(breaksOf([w("a", 0, 60), w("b", 90, 240), w("c", 260, 600)], law)).toBeNull();
  });
});

describe("with the default settings", () => {
  it("still covers every window exactly once, and keeps every rule", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const windows = randomDay(seed);
      const positions = minimalPositions(windows, DEFAULT_PLANNING_SETTINGS);
      expect(positions.flat().map((x) => x.id).sort()).toEqual(windows.map((x) => x.id).sort());
      for (const position of positions) expect(violations(position, DEFAULT_PLANNING_SETTINGS)).toEqual([]);
    }
  });
});

describe("two task types of one flight (docs/spec/jaratok.md)", () => {
  // GOU and HDS of flight f1 follow each other; a free position could take both.
  const gou: PlanWindow = { ...w("gou", 0, 45), flightId: "f1" };
  const hds: PlanWindow = { ...w("hds", 60, 100), flightId: "f1" };

  it("never share a position", () => {
    expect(violations([gou, hds], FREE)).toEqual(["SAME_FLIGHT"]);
    expect(ids(minimalPositions([gou, hds], FREE))).toEqual([["gou"], ["hds"]]);
  });

  it("nor do two tasks of the same type at the same time", () => {
    const ramps = ["r1", "r2"].map((id): PlanWindow => ({ ...w(id, 0, 45), flightId: "f1" }));
    expect(minimalPositions(ramps, FREE)).toHaveLength(2);
    expect(violations(ramps, FREE)).toContain("SAME_FLIGHT");
  });

  it("while the two windows of one task still may", () => {
    const arrival: PlanWindow = { ...w("a", 0, 30), id: "t:ARRIVAL_PART", taskId: "t", flightId: "f2" };
    const departure: PlanWindow = { ...w("d", 120, 180), id: "t:DEPARTURE_PART", taskId: "t", flightId: "f2" };
    expect(violations([arrival, departure], FREE)).toEqual([]);
    expect(minimalPositions([arrival, departure], FREE)).toHaveLength(1);
  });

  it("stay apart after balancing too", () => {
    const other: PlanWindow = { ...w("x", 200, 245), flightId: "f3" };
    for (const position of planDay([gou, hds, other], FREE)) {
      expect(violations(position, FREE)).not.toContain("SAME_FLIGHT");
    }
  });
});

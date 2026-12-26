import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES, DEMO_TEMPLATE_PARAMS } from "@/lib/demo-template";
import { addMinutes, BOTH_PARTS, computeTimeline, diffMinutes, type FlightTimes } from "@/lib/turnaround";
import { SEED_IMPORT_AIRLINE, SEED_IMPORT_TEMPLATE, SEED_TEMPLATE } from "../../prisma/seed-data";
import { planSegments, type SegmentDef } from "./segments";
import { RYANAIR_CODE, starterSegments } from "./starter";

// docs/tervek/feladat-idovonal.md, "Ryanair induló sablonja".

const milestones = DEMO_MILESTONES.map((m) => ({ ...m, id: m.code }));
const segments: SegmentDef[] = starterSegments(RYANAIR_CODE, BOTH_PARTS).map((s, i) => ({
  id: String(i),
  case: s.case,
  parentId: null,
  order: s.order,
  name: s.name,
  color: null,
  start: { anchor: s.startAnchor, offsetMinutes: s.startOffsetMinutes, milestoneId: null },
  end: { anchor: s.endAnchor, offsetMinutes: s.endOffsetMinutes, milestoneId: null },
}));
const sta = new Date("2026-10-01T10:00:00Z");
const ground = (minutes: number): FlightTimes => ({ sta, std: addMinutes(sta, minutes) });
const timelineOf = (flight: FlightTimes) => computeTimeline({ flight, params: SEED_IMPORT_TEMPLATE, milestones, recorded: new Map() });

describe("the Ryanair template", () => {
  it("is Ryanair's in the demo data too, with a window of 65 minutes on a quick turnaround", () => {
    expect(SEED_IMPORT_AIRLINE.iataCode).toBe(RYANAIR_CODE);
    expect(SEED_IMPORT_TEMPLATE).toEqual({ name: "Alap", ...DEFAULT_TEMPLATE_PARAMS });
    const { shape } = timelineOf(ground(25));
    expect(shape.type).toBe("QUICK");
    expect(diffMinutes(shape.windows[0].end, shape.windows[0].start)).toBe(65);
    // The demo airline stays on the demo values.
    expect(SEED_TEMPLATE).toEqual({ name: "Alap", ...DEMO_TEMPLATE_PARAMS });
  });

  it.each([
    ["a turnaround", ground(25)],
    ["a stretched turnaround", ground(144)],
    ["a late turnaround", { ...ground(40), eta: addMinutes(sta, 70) }],
    ["a long turnaround", ground(145)],
    ["an arrival", { sta, std: null }],
    ["a departure", { sta: null, std: sta }],
  ] as [string, FlightTimes][])("has segments that fill the windows of %s without a gap", (_name, flight) => {
    const windows = planSegments(timelineOf(flight), segments);
    expect(windows.length).toBeGreaterThan(0);
    for (const { window, segments: planned } of windows) {
      expect(planned.some((s) => s.outside || s.reversed)).toBe(false);
      let covered = window.start;
      for (const s of planned) {
        expect(+s.start).toBeLessThanOrEqual(+covered);
        if (s.end > covered) covered = s.end;
      }
      expect(planned[0].start).toEqual(window.start);
      expect(covered).toEqual(window.end);
    }
  });

  it("has only the cases its parts can give", () => {
    const cases = (arrival: boolean, departure: boolean) => [...new Set(starterSegments(RYANAIR_CODE, { arrival, departure }).map((s) => s.case))];
    expect(cases(true, true)).toEqual(["TURNAROUND", "ARRIVAL_ONLY", "DEPARTURE_ONLY"]);
    expect(cases(true, false)).toEqual(["ARRIVAL_ONLY"]);
    expect(cases(false, true)).toEqual(["DEPARTURE_ONLY"]);
  });

  it("gives other airlines none", () => {
    expect(starterSegments("ZZ", BOTH_PARTS)).toEqual([]);
  });
});

describe("the migration of an existing database", () => {
  const sql = readFileSync(path.resolve(import.meta.dirname, "../../prisma/migrations/20261226200000_ryanair_template/migration.sql"), "utf8");
  const numbers = (text: string, pattern: RegExp) => Object.fromEntries([...text.matchAll(pattern)].map(([, field, value]) => [field, Number(value)]));
  const [set, where] = sql.slice(sql.indexOf("UPDATE"), sql.indexOf("INSERT")).split("FROM");

  it("sets the new template's values, and only on a template at exactly the demo values", () => {
    expect({ minTurnaroundMinutes: 25, ...numbers(set, /"(\w+)" = (\d+)/g) }).toEqual(DEFAULT_TEMPLATE_PARAMS);
    expect(numbers(where, /AND t\."(\w+)" = (\d+)/g)).toEqual(DEMO_TEMPLATE_PARAMS);
  });

  it("writes the same segments as the code", () => {
    const rows = [...sql.matchAll(/\('(\w+)', (\d+), '([^']+)', '(\w+)', (-?\d+), '(\w+)', (-?\d+)\)/g)].map(([, kind, order, name, startAnchor, start, endAnchor, end]) => ({
      case: kind,
      order: Number(order),
      name,
      startAnchor,
      startOffsetMinutes: Number(start),
      endAnchor,
      endOffsetMinutes: Number(end),
    }));
    expect(rows).toEqual(starterSegments(RYANAIR_CODE, BOTH_PARTS));
  });
});

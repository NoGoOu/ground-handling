import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES, DEMO_TEMPLATE_PARAMS } from "@/lib/demo-template";
import { parseTemplateSnapshot, windowParams } from "@/lib/snapshot";
import { addMinutes, computeTimeline, diffMinutes, type FlightTimes, type MilestoneDef, type OccupancyWindow } from "@/lib/turnaround";

// The four window values (docs/tervek/feladat-idovonal.md, "Foglaltsági ablak:
// három eset"), and that the templates from before them keep their windows.

const demo: MilestoneDef[] = DEMO_MILESTONES.map((m) => ({ ...m, id: m.code }));
const sta = new Date("2026-10-01T10:00:00Z");

const timelineOf = (flight: FlightTimes, params = DEFAULT_TEMPLATE_PARAMS, milestones = demo) =>
  computeTimeline({ flight, params, milestones, recorded: new Map() });

/** The windows in minutes from STA. */
const minutesOf = (windows: OccupancyWindow[]) => windows.map((w) => [w.part, diffMinutes(w.start, sta), diffMinutes(w.end, sta)]);
const ground = (minutes: number): FlightTimes => ({ sta, std: addMinutes(sta, minutes) });

describe("the windows with the Ryanair values", () => {
  it("are one of 65 minutes on a 25-minute turnaround", () => {
    const { shape } = timelineOf(ground(25));
    expect(shape.type).toBe("QUICK");
    expect(minutesOf(shape.windows)).toEqual([["WHOLE", -20, 45]]);
  });

  it("split from 145 minutes on the ground", () => {
    expect(timelineOf(ground(144)).shape).toMatchObject({ type: "QUICK", breakMinutes: 59 });
    const { shape } = timelineOf(ground(145));
    expect(shape).toMatchObject({ type: "LONG", breakMinutes: 60 });
    expect(minutesOf(shape.windows)).toEqual([
      ["ARRIVAL_PART", -20, 25],
      ["DEPARTURE_PART", 85, 165],
    ]);
  });

  it("follow the anchor on a one-sided and on a late flight", () => {
    expect(minutesOf(timelineOf({ sta, std: null }).shape.windows)).toEqual([["ARRIVAL_PART", -20, 25]]);
    expect(minutesOf(timelineOf({ sta: null, std: sta }).shape.windows)).toEqual([["DEPARTURE_PART", -60, 20]]);
    expect(minutesOf(timelineOf({ sta, eta: addMinutes(sta, 30), std: null }).shape.windows)).toEqual([["ARRIVAL_PART", 10, 55]]);
    // Late by 130 minutes, a long turnaround becomes a quick one.
    expect(minutesOf(timelineOf({ ...ground(150), ata: addMinutes(sta, 130) }).shape.windows)).toEqual([["WHOLE", 110, 175]]);
  });

  it("no longer move with an arrival milestone", () => {
    const later = demo.map((m) => (m.code === "LAST_PAX_OUT" ? { ...m, offsetMinutes: 20 } : m));
    expect(timelineOf(ground(300), DEFAULT_TEMPLATE_PARAMS, later).shape).toEqual(timelineOf(ground(300)).shape);
  });
});

interface Older {
  minTurnaroundMinutes: number;
  travelMinutes: number;
  postDepartureMinutes: number;
  departureReportMinutes: number;
  minBreakMinutes: number;
}

describe("the templates from before the four values", () => {
  it("give the demo values their new form", () => {
    const older: Older = { minTurnaroundMinutes: 25, travelMinutes: 5, postDepartureMinutes: 15, departureReportMinutes: 40, minBreakMinutes: 15 };
    expect(windowParams(older, demo)).toEqual(DEMO_TEMPLATE_PARAMS);
    // A departure-only template has no arrival milestone.
    expect(windowParams(older, demo.filter((m) => m.part === "DEPARTURE_PART")).afterArrivalMinutes).toBe(5);
    expect(parseTemplateSnapshot({ params: older, milestones: demo })?.params).toEqual(DEMO_TEMPLATE_PARAMS);
  });

  it("keep their windows on any flight", () => {
    let seed = 1;
    const upTo = (n: number) => (seed = (seed * 48271) % 2147483647) % (n + 1);
    const kinds = { QUICK: 0, LONG: 0, none: 0 };
    for (let i = 0; i < 3000; i++) {
      const older: Older = {
        minTurnaroundMinutes: upTo(60),
        travelMinutes: upTo(20),
        postDepartureMinutes: upTo(40),
        departureReportMinutes: upTo(90),
        minBreakMinutes: upTo(60),
      };
      const milestones = demo.map((m) =>
        m.code === "ATA" || m.code === "ATD" ? m : { ...m, offsetMinutes: upTo(40) * (m.anchor === "ARRIVAL" ? 1 : -1) },
      );
      const side = upTo(5);
      const flight: FlightTimes = {
        sta: side === 1 ? null : sta,
        std: side === 2 ? null : addMinutes(sta, upTo(400)),
        ata: side !== 1 && upTo(2) === 0 ? addMinutes(sta, upTo(200) - 20) : null,
        departureCancelled: side === 3,
      };
      const timeline = timelineOf(flight, windowParams(older, milestones), milestones);

      // The windows as they were: from the last arrival milestone and the travel time.
      const { arrivalAnchor: arrival, departureAnchor: departure, activeKind } = timeline;
      const last = timeline.rows.filter((r) => r.milestone.part === "ARRIVAL_PART").at(-1)?.planned;
      const arrivalEnd = last && addMinutes(last, older.travelMinutes);
      const arrivalStart = arrival && addMinutes(arrival, -older.travelMinutes);
      const departureStart = departure && addMinutes(departure, -older.departureReportMinutes - older.travelMinutes);
      const departureEnd = departure && addMinutes(departure, older.postDepartureMinutes);
      const long = activeKind === "TURNAROUND" && diffMinutes(departureStart!, arrivalEnd!) >= older.minBreakMinutes;
      const expected =
        activeKind === "TURNAROUND" && !long
          ? [{ part: "WHOLE", start: arrivalStart, end: departureEnd }]
          : [
              ...(activeKind !== "DEPARTURE_ONLY" ? [{ part: "ARRIVAL_PART", start: arrivalStart, end: arrivalEnd }] : []),
              ...(activeKind !== "ARRIVAL_ONLY" ? [{ part: "DEPARTURE_PART", start: departureStart, end: departureEnd }] : []),
            ];
      expect(timeline.shape.windows).toEqual(expected);
      expect(timeline.shape.type).toBe(activeKind !== "TURNAROUND" ? null : long ? "LONG" : "QUICK");
      kinds[timeline.shape.type ?? "none"]++;
    }
    expect(Math.min(...Object.values(kinds))).toBeGreaterThan(200);
  });
});

import { describe, expect, it } from "vitest";
import { diffImport, type ExistingFlight } from "@/lib/import/diff";
import { foldSnapshot, legsOf, mergeSnapshots, type LegState } from "./merge";
import { isRefreshOld, refreshPlan, untilNextRound } from "./refresh";
import { sampleRecord, sampleSnapshotText, type SampleRecord } from "./sample.fixture";
import { parseSnapshot, type Snapshot } from "./snapshot";
import { planIkarus, type IkarusPlan } from "./convert";

// The continuous refresh gives what reading all the snapshots at once gives.
// Made-up flights (QQ…, XXQ…), changing the way real ones do: estimates,
// actual times, stands, aircraft given late, swapped and emptied again.

const MINUTE = 60_000;
const START = Date.parse("2026-10-01T04:00:00Z");

/** A small seeded generator, so a failure can be repeated. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
const scheduledText = (d: Date) => `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const timeText = (ms: number) => scheduledText(new Date(ms)).slice(11);

/** A day of flights and the snapshots of it, one every five minutes' worth of change. */
function madeUpDay(seed: number, count = 40): Snapshot[] {
  const next = random(seed);
  const pick = (n: number) => Math.floor(next() * n);
  const aircraft = ["XXQAA", "XXQAB", "XXQAC", "XXQAD", "XXQAE"];
  const flights = Array.from({ length: 24 }, (_, i) => {
    const scheduled = START + pick(20 * 12) * 5 * MINUTE;
    return {
      arrival: i % 2 === 0,
      scheduled,
      record: sampleRecord({
        id: 900001 + i,
        flightNumber: `QQ${100 + i}`,
        scheduledTime: scheduledText(new Date(scheduled)),
        registration: next() < 0.6 ? aircraft[pick(5)] : null,
        standExt: next() < 0.5 ? String(10 + pick(9)) : "",
      }),
    };
  });
  const snapshots: Snapshot[] = [];
  for (let n = 0; n < count; n++) {
    const takenAt = START + n * 30 * MINUTE;
    for (const flight of flights) {
      if (next() < 0.7) continue;
      const change: Partial<SampleRecord>[] = [
        { registration: aircraft[pick(5)] },
        { registration: null },
        { standExt: String(10 + pick(9)) },
        { standExt: "" },
        { estimatedTime: timeText(flight.scheduled + pick(60) * MINUTE) },
        { estimatedTime: null },
        ...(takenAt > flight.scheduled ? [{ actualTime: timeText(flight.scheduled + pick(60) * MINUTE) }] : []),
      ];
      Object.assign(flight.record, change[pick(change.length)]);
    }
    // The list is a rolling window: flights leave it two hours after.
    const listed = flights.filter((f) => f.scheduled > takenAt - 120 * MINUTE);
    const of = (arrival: boolean) => listed.filter((f) => f.arrival === arrival).map((f) => ({ ...f.record }));
    const parsed = parseSnapshot(sampleSnapshotText(of(true), of(false)), new Date(takenAt));
    if (!parsed.ok) throw new Error(parsed.error);
    snapshots.push(parsed.snapshot);
  }
  return snapshots;
}

const MADE_UP = (airline: string) => airline === "QQ";
const QQ = { id: "qq", code: "QQ", hasRules: true, handles: () => true };

/** The flights after an import, as the save (lib/data/imports.ts) leaves them; only what the pairing needs. */
function saved(flights: ExistingFlight[], plan: IkarusPlan): { flights: ExistingFlight[]; conflicts: number } {
  const diff = diffImport({ plan: { turnarounds: plan.turnarounds.map((t) => t.imported) }, existing: flights, airlines: [QQ], profileId: "ikarus", period: null, rearrange: true });
  const byId = new Map(flights.map((f) => [f.id, { ...f }]));
  const without = (part: "arrival" | "departure") =>
    part === "arrival"
      ? { inboundFlightNumber: null, arrivalFlightDate: null, origin: null, sta: null, arrivalRegistration: null, arrivalAodbId: null }
      : { outboundFlightNumber: null, departureFlightDate: null, destination: null, std: null, departureRegistration: null, departureAodbId: null };
  for (const e of diff.entries) if (e.kind === "changed" && e.merges) byId.delete(e.merges);
  for (const e of diff.entries) {
    if (e.kind !== "changed" || !e.repair) continue;
    Object.assign(byId.get(e.flightId)!, without(e.kept === "ARRIVAL_PART" ? "departure" : "arrival"));
    if (e.takesDepartureOf) Object.assign(byId.get(e.takesDepartureOf)!, without("departure"));
  }
  for (const e of diff.entries) {
    if (e.kind === "conflict" || e.kind === "error") continue;
    const { arrival, departure } = e.turnaround;
    const flight: Partial<ExistingFlight> = !("flightId" in e) ? {} : byId.get(e.flightId)!;
    const id = !("flightId" in e) ? `f${arrival?.aodbId ?? "-"}/${departure?.aodbId ?? "-"}/${byId.size}` : e.flightId;
    byId.set(id, {
      ...flight,
      id,
      airline: "QQ",
      inboundFlightNumber: arrival?.flightNumber ?? null,
      outboundFlightNumber: departure?.flightNumber ?? null,
      arrivalFlightDate: arrival?.flightDate ?? null,
      departureFlightDate: departure?.flightDate ?? null,
      origin: arrival?.origin ?? null,
      destination: departure?.destination ?? null,
      sta: arrival?.sta ?? null,
      std: departure?.std ?? null,
      aircraftType: departure?.aircraftType ?? arrival?.aircraftType ?? null,
      aircraftConfig: null,
      arrivalRegistration: arrival?.registration ?? flight.arrivalRegistration ?? null,
      departureRegistration: departure?.registration ?? flight.departureRegistration ?? null,
      importProfileId: "ikarus",
      source: "IMPORT",
      operational: false,
      arrivalAodbId: arrival?.aodbId ?? null,
      departureAodbId: departure?.aodbId ?? null,
    });
  }
  return { flights: [...byId.values()], conflicts: diff.entries.filter((e) => e.kind === "conflict").length };
}

const content = (flights: ExistingFlight[]) =>
  flights
    .map((f) => [f.arrivalAodbId, f.departureAodbId, f.sta?.toISOString(), f.std?.toISOString(), f.arrivalRegistration, f.departureRegistration].join("|"))
    .sort();

describe("snapshot by snapshot", () => {
  it("gives the same legs as all at once", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const snapshots = madeUpDay(seed);
      const state: LegState = new Map();
      for (const snapshot of snapshots) foldSnapshot(state, snapshot);
      expect(legsOf(state)).toEqual(mergeSnapshots(snapshots).legs);
    }
  });

  it("gives the same flights as all at once, also when aircraft are swapped", () => {
    let swaps = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const snapshots = madeUpDay(seed);
      const state: LegState = new Map();
      let flights: ExistingFlight[] = [];
      let before = "";
      for (const snapshot of snapshots) {
        foldSnapshot(state, snapshot);
        const step = saved(flights, refreshPlan(state, snapshot.takenAt, MADE_UP).plan);
        expect(step.conflicts, `seed ${seed}`).toBe(0);
        flights = step.flights;
        const pairs = flights.map((f) => `${f.arrivalAodbId}|${f.departureAodbId}`).sort().join();
        if (before && pairs !== before) swaps++;
        before = pairs;
      }
      const all = mergeSnapshots(snapshots).legs;
      const atOnce = saved([], planIkarus(all, { start: "2026-09-30", end: "2026-10-03" }));
      expect(content(flights), `seed ${seed}`).toEqual(content(atOnce.flights));
    }
    // The made-up days do re-pair: the test is not empty.
    expect(swaps).toBeGreaterThan(200);
  });

  it("keeps a turnaround whole when its arrival is about to be forgotten", () => {
    const arrival = sampleRecord({ id: 1, flightNumber: "QQ1", scheduledTime: "01.10.2026 20:00" });
    const departure = sampleRecord({ id: 2, flightNumber: "QQ2", scheduledTime: "02.10.2026 19:00" });
    const parsed = parseSnapshot(sampleSnapshotText([arrival], [departure]), new Date("2026-10-01T18:00:00Z"));
    const state: LegState = new Map();
    if (parsed.ok) foldSnapshot(state, parsed.snapshot);
    for (let day = 1; day <= 9; day++) {
      const { plan } = refreshPlan(state, new Date(`2026-10-0${day}T18:30:00Z`), MADE_UP);
      // Written as one turnaround, then not at all; never as two halves.
      for (const { imported } of plan.turnarounds) expect(imported.kind).toBe("TURNAROUND");
    }
    expect(state.size).toBe(0);
  });
});

describe("operational data on a swapped turnaround", () => {
  it("keeps its pairing: a swap stays a conflict for a decision by hand", () => {
    const at = (reg1: string, reg2: string) => {
      const list = (id: number, flightNumber: string, time: string, registration: string) => sampleRecord({ id, flightNumber, scheduledTime: `01.10.2026 ${time}`, registration });
      const parsed = parseSnapshot(
        sampleSnapshotText([list(1, "QQ1", "08:00", "XXQAA"), list(2, "QQ3", "08:10", "XXQAB")], [list(3, "QQ2", "09:00", reg1), list(4, "QQ4", "09:10", reg2)]),
        new Date("2026-10-01T06:00:00Z"),
      );
      if (!parsed.ok) throw new Error();
      return planIkarus(mergeSnapshots([parsed.snapshot]).legs, { start: "2026-10-01", end: "2026-10-01" });
    };
    const { flights } = saved([], at("XXQAA", "XXQAB"));
    const swapped = at("XXQAB", "XXQAA");
    expect(saved(flights, swapped).flights.map((f) => [f.arrivalAodbId, f.departureAodbId]).sort()).toEqual([[1, 4], [2, 3]]);
    const assigned = flights.map((f, i) => ({ ...f, operational: i === 0 }));
    expect(saved(assigned, swapped).conflicts).toBeGreaterThan(0);
  });
});

describe("the timing", () => {
  it("runs on whole five minutes", () => {
    expect(untilNextRound(new Date("2026-10-01T06:00:00Z"))).toBe(5 * MINUTE);
    expect(untilNextRound(new Date("2026-10-01T06:03:30Z"))).toBe(1.5 * MINUTE);
  });

  it("warns when the last success, or before it the start, is older than 30 minutes", () => {
    const now = new Date("2026-10-01T12:00:00Z");
    const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE);
    expect(isRefreshOld({ startedAt: ago(600), lastSuccessAt: ago(30) }, now)).toBe(false);
    expect(isRefreshOld({ startedAt: ago(600), lastSuccessAt: ago(31) }, now)).toBe(true);
    expect(isRefreshOld({ startedAt: ago(5), lastSuccessAt: null }, now)).toBe(false);
    expect(isRefreshOld({ startedAt: ago(31), lastSuccessAt: null }, now)).toBe(true);
  });
});

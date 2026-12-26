import { ikarusProfileId, loadLiveStates } from "@/lib/data/ikarus";
import { loadAirlines, loadExistingFlights, type FlightExtra } from "@/lib/data/imports";
import { liveChanges, liveData, type IkarusPlan, type LiveState } from "@/lib/ikarus/convert";
import type { Handles } from "@/lib/ikarus/handled";
import type { IkarusLeg } from "@/lib/ikarus/merge";
import type { IkarusTurnaround } from "@/lib/ikarus/pairing";
import { diffImport, type AirlineInfo, type ImportDiff } from "@/lib/import/diff";
import type { ImportedTurnaround } from "@/lib/import/pairing";
import { RYANAIR_CODE } from "@/lib/timeline/starter";
import { addDays, localDayRange } from "@/lib/time";

// The core of the Ikarus import (docs/spec/jaratrend-import.md, "Mit ír a
// járatra"), shared by the command (scripts/ikarus-import.ts) and the
// continuous refresh (lib/data/ikarus-refresh.ts): the plan against the
// database, and what is written on each flight.

/** The days around the range read too, so turnarounds across its edges pair and departures still in the window count. */
export const MARGIN_DAYS = 2;

/**
 * Which legs are taken in, by the airlines' settings; an airline not in the
 * system is not handled. Ryanair is the exception: the import makes it, as the
 * one airline handled from the start.
 */
export async function loadHandles(): Promise<Handles> {
  const known = new Map((await loadAirlines()).map((airline) => [airline.code, airline]));
  return (code, aircraftType) => known.get(code)?.handles(aircraftType) ?? code === RYANAIR_CODE;
}

export interface PreparedImport {
  turnarounds: { ikarus: IkarusTurnaround; imported: ImportedTurnaround }[];
  diff: ImportDiff;
  live: Map<string, LiveState>;
  newAirlineCodes: string[];
  /** The stand of each known leg, by direction and AODB id. */
  stands: Map<string, string | null>;
}

const standKey = (direction: IkarusLeg["direction"], aodbId: number) => `${direction}|${aodbId}`;

/** The dry run against the database as it is now. */
export async function prepareImport(
  plan: IkarusPlan,
  legs: readonly IkarusLeg[],
  range: { start: string; end: string },
): Promise<PreparedImport> {
  const airlines = await loadAirlines();
  const known = new Set(airlines.map((a) => a.code));
  const newAirlineCodes = [...new Set(plan.turnarounds.map((x) => x.imported.airline))].filter((code) => !known.has(code)).sort();
  // In the dry run an unknown airline stands for the one the import would make.
  const withNew: AirlineInfo[] = [...airlines, ...newAirlineCodes.map((code) => ({ id: `new:${code}`, code, hasRules: true, handles: () => true }))];
  const window = { start: localDayRange(addDays(range.start, -MARGIN_DAYS)).start, end: localDayRange(addDays(range.end, MARGIN_DAYS)).end };
  const existing = await loadExistingFlights(window, { ikarus: true });
  const diff = diffImport({
    plan: { turnarounds: plan.turnarounds.map((x) => x.imported) },
    existing,
    airlines: withNew,
    profileId: await ikarusProfileId(null),
    // The backup is a rolling window, not a schedule: nothing is marked missing.
    period: null,
    rearrange: true,
  });
  const flightIds = diff.entries.flatMap((e) => (e.kind === "changed" || e.kind === "unchanged" ? [e.flightId] : []));
  return {
    turnarounds: plan.turnarounds,
    diff,
    live: await loadLiveStates(flightIds),
    newAirlineCodes,
    stands: new Map(legs.map((leg) => [standKey(leg.direction, leg.aodbId), leg.stand])),
  };
}

/** For the save: the Ikarus fields per turnaround; on an unchanged flight only when something differs. */
export function extraFor(prepared: PreparedImport): (turnaround: ImportedTurnaround, flightId: string | null) => FlightExtra | null {
  const ikarusOf = new Map(prepared.turnarounds.map((x) => [x.imported, x.ikarus]));
  const changed = new Set(prepared.diff.entries.flatMap((e) => (e.kind === "changed" ? [e.flightId] : [])));
  return (turnaround, flightId) => {
    const ikarus = ikarusOf.get(turnaround)!;
    const current = flightId ? (prepared.live.get(flightId) ?? null) : null;
    const data = liveData(ikarus, current);
    // The stand of a leg the flight gives up goes with the leg.
    if (current?.stand && data.stand === undefined) {
      const lost = [
        ...(current.arrivalAodbId !== null && current.arrivalAodbId !== data.arrivalAodbId ? [standKey("ARRIVAL", current.arrivalAodbId)] : []),
        ...(current.departureAodbId !== null && current.departureAodbId !== data.departureAodbId ? [standKey("DEPARTURE", current.departureAodbId)] : []),
      ];
      if (lost.some((key) => prepared.stands.get(key) === current.stand)) data.stand = null;
    }
    if (!flightId || changed.has(flightId)) return data;
    return current && liveChanges(data, current).length > 0 ? data : null;
  };
}

/** How many flights the import makes, changes or leaves. */
export function importCounts(prepared: PreparedImport) {
  const { entries } = prepared.diff;
  const count = (kind: string) => entries.filter((e) => e.kind === kind).length;
  const extra = extraFor(prepared);
  const conflicts = entries.flatMap((e) => (e.kind === "conflict" ? [e.reason] : []));
  return {
    new: count("new"),
    changed: count("changed"),
    live: entries.filter((e) => e.kind === "unchanged" && extra(e.turnaround, e.flightId) !== null).length,
    unchanged: entries.filter((e) => e.kind === "unchanged" && extra(e.turnaround, e.flightId) === null).length,
    repaired: entries.filter((e) => e.kind === "changed" && e.repair).length,
    merged: entries.filter((e) => e.kind === "changed" && !!e.merges).length,
    conflicts: conflicts.length,
    operational: conflicts.filter((r) => r === "operational").length,
    merge: conflicts.filter((r) => r === "merge").length,
    lostLeg: conflicts.filter((r) => r === "lostLeg").length,
    errors: count("error"),
  };
}

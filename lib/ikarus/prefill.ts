import type { SheetInfo } from "@/lib/rule-sheets/workbook";
import { AIRLINE_CODE, type Cell, type Setup } from "@/lib/rule-sheets/columns";
import type { IkarusLeg } from "./merge";

// The airline workbook filled in from the backup
// (docs/tervek/feladat-szabalyok.md, "Beolvasás Excelből", "Előkitöltés az
// Ikarus-mentésből"): what flies here, for the owner to say what we handle. Pure.

type Facts = Pick<IkarusLeg, "airline" | "stand" | "aircraftType">;

/** How many of the most frequent ones a cell names. */
const FREQUENT = 5;

class Tally {
  readonly flights = new Map<string, number>();
  private readonly with_ = new Map<string, Map<string, number>>();

  add(key: string, other: string | null) {
    this.flights.set(key, (this.flights.get(key) ?? 0) + 1);
    if (!other) return;
    const counts = this.with_.get(key) ?? new Map<string, number>();
    this.with_.set(key, counts.set(other, (counts.get(other) ?? 0) + 1));
  }

  /** The ones seen with it, the most frequent first. */
  frequent(key: string): string {
    return [...(this.with_.get(key) ?? [])]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, FREQUENT)
      .map(([other]) => other)
      .join(", ");
  }
}

const clean = (code: string | null) => code?.replace(/\s+/g, "").toUpperCase() || null;

/**
 * What is set now, with a row more for every airline (not handled), stand and
 * aircraft type of the legs that is not there yet, and the counts beside them.
 */
export function prefill(current: Setup, legs: readonly Facts[]): { setup: Setup; info: SheetInfo } {
  const [airlines, stands, types] = [new Tally(), new Tally(), new Tally()];
  for (const leg of legs) {
    const [airline, stand, type] = [clean(leg.airline), clean(leg.stand), clean(leg.aircraftType)];
    if (!airline || !AIRLINE_CODE.test(airline)) continue;
    airlines.add(airline, type);
    if (stand) stands.add(stand, airline);
    if (type) types.add(type, airline);
  }
  const added = <T extends { code: string }>(rows: readonly T[], tally: Tally, make: (code: string) => T): T[] => {
    const known = new Set(rows.map((row) => row.code));
    return [...rows, ...[...tally.flights.keys()].filter((code) => !known.has(code)).map(make)].sort(
      (a, b) => (tally.flights.get(b.code) ?? 0) - (tally.flights.get(a.code) ?? 0) || a.code.localeCompare(b.code),
    );
  };
  const infoOf = (rows: readonly { code: string }[], tally: Tally, column: string) =>
    new Map<string, Record<string, Cell>>(rows.map(({ code }) => [code, { flights: tally.flights.get(code) ?? 0, [column]: tally.frequent(code) || null }]));

  const setup: Setup = {
    ...current,
    airlines: added(current.airlines, airlines, (code) => ({ code, name: code, handling: "NO", character: "PAX", handledParts: "BOTH", note: null })),
    stands: added(current.stands, stands, (code) => ({ code, bridge: null, note: null })),
    aircraftTypes: added(current.aircraftTypes, types, (code) => ({ code, cargo: null, note: null })),
  };
  return {
    setup,
    info: {
      airlines: infoOf(setup.airlines, airlines, "types"),
      stands: infoOf(setup.stands, stands, "airlines"),
      aircraftTypes: infoOf(setup.aircraftTypes, types, "airlines"),
    },
  };
}

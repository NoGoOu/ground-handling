import type { IkarusLeg } from "./merge";

/** Whether we handle an airline's flight with this aircraft type (docs/tervek/feladat-szabalyok.md, "Adatok"). */
export type Handles = (airline: string, aircraftType: string | null) => boolean;

/** The legs we handle; the rest is left out, not an error. */
export function handledLegs(legs: readonly IkarusLeg[], handles: Handles): { legs: IkarusLeg[]; skipped: number } {
  const kept = legs.filter((leg) => handles(leg.airline, leg.aircraftType));
  return { legs: kept, skipped: legs.length - kept.length };
}

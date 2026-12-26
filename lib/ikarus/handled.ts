import { RYANAIR_CODE } from "@/lib/timeline/starter";
import type { IkarusLeg } from "./merge";

// The airlines whose flights the Ikarus import and refresh take. Only
// Ryanair's task times are known yet (the owner's decision, 26 December 2026);
// the airline's own "kezeljük-e" setting takes this over
// (docs/tervek/feladat-szabalyok.md, "Adatok").

export const HANDLED_AIRLINES: ReadonlySet<string> = new Set([RYANAIR_CODE]);

/** The legs of the handled airlines; the rest is left out, not an error. */
export function handledLegs(
  legs: readonly IkarusLeg[],
  airlines: ReadonlySet<string> = HANDLED_AIRLINES,
): { legs: IkarusLeg[]; skipped: number } {
  const kept = legs.filter((leg) => airlines.has(leg.airline));
  return { legs: kept, skipped: legs.length - kept.length };
}

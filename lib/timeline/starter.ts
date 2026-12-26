import { hasPart, partsKind, type Anchor, type FlightKind, type TemplateParts } from "@/lib/turnaround";

// The segments a new template starts with (docs/tervek/feladat-idovonal.md,
// "Ryanair induló sablonja"): only Ryanair's are known. The edges of the
// windows are the owner's, the times inside them placeholders. Pure.

export const RYANAIR_CODE = "FR";

type End = [Anchor, number];
const arr = (offset: number): End => ["ARRIVAL", offset];
const dep = (offset: number): End => ["DEPARTURE", offset];

const RYANAIR_SEGMENTS: Record<FlightKind, readonly [name: string, start: End, end: End][]> = {
  TURNAROUND: [
    ["Előkészület", arr(-20), arr(-10)],
    ["Kiutazás", arr(-10), arr(-4)],
    ["Tartalék", arr(-4), arr(0)],
    ["Kiszállítás", arr(0), arr(10)],
    ["Tankolás", arr(4), arr(14)],
    ["Beszállítás", arr(10), dep(0)],
    ["Pushback", dep(0), dep(5)],
    ["Visszaút", dep(5), dep(10)],
    ["Papírmunka", dep(10), dep(17)],
    ["Tartalék", dep(17), dep(20)],
  ],
  ARRIVAL_ONLY: [
    ["Előkészület", arr(-20), arr(-10)],
    ["Kiutazás", arr(-10), arr(-4)],
    ["Tartalék", arr(-4), arr(0)],
    ["Kiszállítás", arr(0), arr(10)],
    ["Visszaút", arr(10), arr(15)],
    ["Papírmunka", arr(15), arr(22)],
    ["Tartalék", arr(22), arr(25)],
  ],
  DEPARTURE_ONLY: [
    ["Előkészület", dep(-60), dep(-50)],
    ["Kiutazás", dep(-50), dep(-44)],
    ["Tankolás", dep(-44), dep(-30)],
    ["Beszállítás", dep(-30), dep(0)],
    ["Pushback", dep(0), dep(5)],
    ["Visszaút", dep(5), dep(10)],
    ["Papírmunka", dep(10), dep(17)],
    ["Tartalék", dep(17), dep(20)],
  ],
};

export interface StarterSegment {
  case: FlightKind;
  order: number;
  name: string;
  startAnchor: Anchor;
  startOffsetMinutes: number;
  endAnchor: Anchor;
  endOffsetMinutes: number;
}

/**
 * The segments of an airline's new template, in the cases its parts can give; a
 * template with both parts can have all three. None for the other airlines.
 */
export function starterSegments(iataCode: string, parts: TemplateParts): StarterSegment[] {
  if (iataCode !== RYANAIR_CODE) return [];
  const kind = partsKind("TURNAROUND", parts);
  const cases = (Object.keys(RYANAIR_SEGMENTS) as FlightKind[]).filter((c) =>
    kind === "TURNAROUND" ? true : c !== "TURNAROUND" && hasPart(kind, c === "ARRIVAL_ONLY" ? "ARRIVAL_PART" : "DEPARTURE_PART"),
  );
  return cases.flatMap((c) =>
    RYANAIR_SEGMENTS[c].map(([name, [startAnchor, startOffsetMinutes], [endAnchor, endOffsetMinutes]], i) => ({
      case: c,
      order: i + 1,
      name,
      startAnchor,
      startOffsetMinutes,
      endAnchor,
      endOffsetMinutes,
    })),
  );
}

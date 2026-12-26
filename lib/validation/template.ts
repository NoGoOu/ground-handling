import { messages } from "@/lib/messages";
import { ATA_CODE, ATD_CODE, BOTH_PARTS, sortByOrder, type MilestoneDef, type Part, type TemplateParts } from "@/lib/turnaround";

// The rules of a milestone list: docs/spec/jaratok.md, "Sablon és mérföldkövek".

const e = messages.templateForm.errors;

/** The fixed settings of the two system milestones. */
const LOCKED_MILESTONES: Record<string, Pick<MilestoneDef, "anchor" | "offsetMinutes" | "required" | "part">> = {
  [ATA_CODE]: { anchor: "ARRIVAL", offsetMinutes: 0, required: true, part: "ARRIVAL_PART" },
  [ATD_CODE]: { anchor: "DEPARTURE", offsetMinutes: 0, required: true, part: "DEPARTURE_PART" },
};

type StructureItem = Pick<MilestoneDef, "order" | "code" | "anchor" | "offsetMinutes" | "required" | "part">;

/**
 * Checks a whole milestone list; returns an error message or null. Since the
 * task types (docs/spec/jaratok.md, "Feladattípusok") a template may have one
 * part only: ATA is required with an arrival part, ATD with a departure part,
 * and no milestone may belong to a part the template does not have.
 */
export function templateStructureError(
  milestones: readonly StructureItem[],
  parts: TemplateParts = BOTH_PARTS,
): string | null {
  const sorted = sortByOrder(milestones);
  const codes = sorted.map((m) => m.code);
  if (new Set(codes).size !== codes.length) return e.codeTaken;
  const hasPart = (part: Part) => (part === "ARRIVAL_PART" ? parts.arrival : parts.departure);
  if (sorted.some((m) => !hasPart(m.part))) return e.partNotInTemplate;
  if ((parts.arrival && !codes.includes(ATA_CODE)) || (parts.departure && !codes.includes(ATD_CODE))) {
    return e.missingSystemMilestone;
  }
  for (const m of sorted) {
    const locked = LOCKED_MILESTONES[m.code];
    if (
      locked &&
      (m.anchor !== locked.anchor ||
        m.offsetMinutes !== locked.offsetMinutes ||
        m.required !== locked.required ||
        m.part !== locked.part)
    ) {
      return messages.templateForm.locked;
    }
  }
  if (parts.arrival && codes[0] !== ATA_CODE) return e.ataFirst;
  if (parts.departure && codes.at(-1) !== ATD_CODE) return e.atdLast;
  const firstDeparture = sorted.findIndex((m) => m.part === "DEPARTURE_PART");
  if (firstDeparture >= 0 && sorted.slice(firstDeparture).some((m) => m.part === "ARRIVAL_PART")) {
    return e.partOrder;
  }
  return null;
}

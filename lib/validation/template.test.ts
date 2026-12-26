import { describe, expect, it } from "vitest";
import { DEMO_MILESTONES } from "@/lib/demo-template";
import { messages } from "@/lib/messages";
import { templateStructureError } from "@/lib/validation/template";

const e = messages.templateForm.errors;
const demo = DEMO_MILESTONES.map((m) => ({ ...m, id: m.code }));

function reorder(ids: string[]) {
  return ids.map((id, i) => ({ ...demo.find((m) => m.id === id)!, order: i + 1 }));
}

/** The ids with one milestone and the next changing places. */
function swappedWithNext(id: string): string[] {
  const ids = demo.map((m) => m.id);
  const at = ids.indexOf(id);
  [ids[at], ids[at + 1]] = [ids[at + 1], ids[at]];
  return ids;
}

describe("template structure", () => {
  it("accepts the demo template", () => {
    expect(templateStructureError(demo)).toBeNull();
  });

  it("requires ATA and ATD", () => {
    expect(templateStructureError(demo.filter((m) => m.code !== "ATA"))).toBe(e.missingSystemMilestone);
    expect(templateStructureError(demo.filter((m) => m.code !== "ATD"))).toBe(e.missingSystemMilestone);
  });

  it("keeps ATA first and ATD last", () => {
    const ids = demo.map((m) => m.id);
    expect(templateStructureError(reorder(swappedWithNext("ATA")))).toBe(e.ataFirst);
    expect(templateStructureError(reorder([...ids.slice(0, 8), "ATD", ids[8]]))).toBe(e.atdLast);
  });

  it("locks the ATA and ATD settings", () => {
    const changed = demo.map((m) => (m.code === "ATA" ? { ...m, offsetMinutes: 3 } : m));
    expect(templateStructureError(changed)).toBe(messages.templateForm.locked);
    const optional = demo.map((m) => (m.code === "ATD" ? { ...m, required: false } : m));
    expect(templateStructureError(optional)).toBe(messages.templateForm.locked);
  });

  it("keeps the arrival part before the departure part", () => {
    // Swapping Last pax out (arrival) and First pax in (departure).
    expect(templateStructureError(reorder(swappedWithNext("LAST_PAX_OUT")))).toBe(e.partOrder);
  });

  it("rejects duplicate codes", () => {
    const duplicate = [...demo, { ...demo[1], id: "x", order: 99 }];
    expect(templateStructureError(duplicate)).toBe(e.codeTaken);
  });
});

describe("templates with one part (docs/spec/jaratok.md)", () => {
  const departureOnly = demo.filter((m) => m.part === "DEPARTURE_PART").map((m, i) => ({ ...m, order: i + 1 }));
  const arrivalOnly = demo.filter((m) => m.part === "ARRIVAL_PART").map((m, i) => ({ ...m, order: i + 1 }));
  const DEPARTURE = { arrival: false, departure: true };
  const ARRIVAL = { arrival: true, departure: false };

  it("need only the system milestone of their part", () => {
    expect(templateStructureError(departureOnly, DEPARTURE)).toBeNull();
    expect(templateStructureError(arrivalOnly, ARRIVAL)).toBeNull();
    expect(templateStructureError(departureOnly.filter((m) => m.code !== "ATD"), DEPARTURE)).toBe(e.missingSystemMilestone);
    expect(templateStructureError(arrivalOnly.filter((m) => m.code !== "ATA"), ARRIVAL)).toBe(e.missingSystemMilestone);
  });

  it("keep ATA first only with an arrival part, ATD last only with a departure part", () => {
    expect(templateStructureError(arrivalOnly.map((m) => (m.code === "ATA" ? { ...m, order: 99 } : m)), ARRIVAL)).toBe(e.ataFirst);
    expect(templateStructureError(departureOnly.map((m) => (m.code === "ATD" ? { ...m, order: 0 } : m)), DEPARTURE)).toBe(e.atdLast);
  });

  it("take no milestone of a part they do not have", () => {
    expect(templateStructureError(demo, DEPARTURE)).toBe(e.partNotInTemplate);
    expect(templateStructureError(demo, ARRIVAL)).toBe(e.partNotInTemplate);
  });
});

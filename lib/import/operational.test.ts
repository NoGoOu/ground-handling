import { describe, expect, it } from "vitest";
import { isOperational, type OperationalFacts } from "@/lib/import/operational";

const at = new Date("2026-10-01T08:00:00Z");
const free = { arrivalLocked: false, departureLocked: false, begun: false };
const quiet: OperationalFacts = {
  events: 0,
  eta: null,
  etd: null,
  ata: null,
  atd: null,
  etaSource: null,
  etdSource: null,
  arrivalCancelled: false,
  departureCancelled: false,
  arrivalAodbId: null,
  departureAodbId: null,
  tasks: [{ arrivalAgentId: null, departureAgentId: null, ...free, records: 0 }],
};

describe("operational data of a flight", () => {
  it("counts estimates, actuals, cancellations, assignments, records and log entries for the schedule import", () => {
    expect(isOperational(quiet)).toBe(false);
    for (const facts of [
      { eta: at, etaSource: "IKARUS" as const },
      { atd: at },
      { departureCancelled: true },
      { events: 1 },
      { tasks: [{ arrivalAgentId: "u1", departureAgentId: null, ...free, records: 0 }] },
      { tasks: [{ arrivalAgentId: null, departureAgentId: null, ...free, records: 2 }] },
    ]) {
      expect(isOperational({ ...quiet, ...facts })).toBe(true);
    }
  });

  it("leaves out what the Ikarus import wrote itself on its re-runs", () => {
    const ikarus = { ikarus: true };
    expect(isOperational({ ...quiet, eta: at, etaSource: "IKARUS", etd: at, etdSource: "IKARUS" }, ikarus)).toBe(false);
    expect(isOperational({ ...quiet, ata: at, arrivalAodbId: 1, atd: at, departureAodbId: 2 }, ikarus)).toBe(false);
    // A delay recorded by hand, an actual on a part Ikarus does not know, and the rest still count.
    expect(isOperational({ ...quiet, eta: at, etaSource: "MANUAL" }, ikarus)).toBe(true);
    expect(isOperational({ ...quiet, atd: at, arrivalAodbId: 1 }, ikarus)).toBe(true);
    expect(isOperational({ ...quiet, events: 1 }, ikarus)).toBe(true);
    expect(isOperational({ ...quiet, tasks: [{ arrivalAgentId: null, departureAgentId: "u2", ...free, departureLocked: true, records: 0 }] }, ikarus)).toBe(true);
  });

  it("an assignment the dispatcher may still move does not hold up a new pairing, a locked or begun one does", () => {
    const task = { arrivalAgentId: "u1", departureAgentId: "u1", ...free, records: 0 };
    const operational = (more: Partial<typeof task>, ikarus: boolean) => isOperational({ ...quiet, tasks: [{ ...task, ...more }] }, { ikarus });
    expect(operational({}, true)).toBe(false);
    expect(operational({ arrivalLocked: true }, true)).toBe(true);
    expect(operational({ begun: true }, true)).toBe(true);
    expect(operational({ records: 1 }, true)).toBe(true);
    // The schedule import never moves an assigned flight.
    expect(operational({}, false)).toBe(true);
  });
});

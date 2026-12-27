import { describe, expect, it } from "vitest";
import { isLocked, lockUpdate, locksAfter } from "./locks";

const before = { arrivalAgentId: "anna", departureAgentId: null, arrivalLocked: false, departureLocked: false };

describe("locks of the assignments", () => {
  it("lock only the part somebody was given to by hand", () => {
    expect(locksAfter(before, { arrivalAgentId: "anna", departureAgentId: "bela" }, false)).toEqual({ arrivalLocked: false, departureLocked: true });
    expect(locksAfter(before, { arrivalAgentId: "bela", departureAgentId: null }, false)).toEqual({ arrivalLocked: true, departureLocked: false });
  });

  it("clearing by hand opens the part, an untouched lock stays", () => {
    const locked = { arrivalAgentId: "anna", departureAgentId: "bela", arrivalLocked: true, departureLocked: true };
    expect(locksAfter(locked, { arrivalAgentId: null, departureAgentId: "bela" }, false)).toEqual({ arrivalLocked: false, departureLocked: true });
  });

  it("a quick turnaround is locked and opened as one", () => {
    expect(locksAfter(before, { arrivalAgentId: "bela", departureAgentId: "bela" }, true)).toEqual({ arrivalLocked: true, departureLocked: true });
    expect(locksAfter(before, { arrivalAgentId: null, departureAgentId: null }, true)).toEqual({ arrivalLocked: false, departureLocked: false });
    expect(lockUpdate("WHOLE", true)).toEqual({ arrivalLocked: true, departureLocked: true });
    expect(isLocked("WHOLE", { arrivalLocked: false, departureLocked: true })).toBe(true);
    expect(isLocked("ARRIVAL_PART", { arrivalLocked: false, departureLocked: true })).toBe(false);
  });
});

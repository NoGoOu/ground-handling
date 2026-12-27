// The lock of an assignment (docs/tervek/pi-teszt.md, "Mihez nyúlhat"): what is
// assigned by hand locks itself, what is cleared by hand is the dispatcher's
// again. Pure.

export interface PartAgents {
  arrivalAgentId: string | null;
  departureAgentId: string | null;
}

export interface PartLocks {
  arrivalLocked: boolean;
  departureLocked: boolean;
}

/**
 * The locks after agents were set by hand: only the parts that got somebody
 * else change. A quick turnaround is one piece of work, so its two parts are
 * locked together.
 */
export function locksAfter(before: PartAgents & PartLocks, after: PartAgents, quick: boolean): PartLocks {
  const arrival = before.arrivalAgentId !== after.arrivalAgentId;
  const departure = before.departureAgentId !== after.departureAgentId;
  if (quick && (arrival || departure)) return { arrivalLocked: !!after.arrivalAgentId, departureLocked: !!after.arrivalAgentId };
  return {
    arrivalLocked: arrival ? !!after.arrivalAgentId : before.arrivalLocked,
    departureLocked: departure ? !!after.departureAgentId : before.departureLocked,
  };
}

/** The columns of a window's lock: of its part, or of both on a quick turnaround. */
export function lockUpdate(part: "WHOLE" | "ARRIVAL_PART" | "DEPARTURE_PART", locked: boolean): Partial<PartLocks> {
  return {
    ...(part === "DEPARTURE_PART" ? {} : { arrivalLocked: locked }),
    ...(part === "ARRIVAL_PART" ? {} : { departureLocked: locked }),
  };
}

/** Whether a window is locked: a quick turnaround when either of its parts is. */
export function isLocked(part: "WHOLE" | "ARRIVAL_PART" | "DEPARTURE_PART", locks: PartLocks): boolean {
  if (part === "WHOLE") return locks.arrivalLocked || locks.departureLocked;
  return part === "ARRIVAL_PART" ? locks.arrivalLocked : locks.departureLocked;
}

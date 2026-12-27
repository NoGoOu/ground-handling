import type { AdHocMoment, TaskStatus } from "@/generated/prisma/enums";
import type { OccupancyWindow } from "@/lib/turnaround";

// Tasks not tied to a flight (docs/tervek/adhoc-feladatok.md, "Az ad hoc
// feladat"). Pure functions.

const MINUTE_MS = 60_000;

export interface AdHocTimes {
  start: Date;
  end: Date;
  travelBeforeMinutes: number;
  travelAfterMinutes: number;
}

/** The one occupancy window: the work with the travel around it, half-open. */
export function adHocWindow(times: AdHocTimes): OccupancyWindow {
  return {
    part: "WHOLE",
    start: new Date(times.start.getTime() - times.travelBeforeMinutes * MINUTE_MS),
    end: new Date(times.end.getTime() + times.travelAfterMinutes * MINUTE_MS),
  };
}

/** "Raktár 2"; the only place of a task goes without a number. */
export const placeLabel = (name: string, number: number, count: number) => (count > 1 ? `${name} ${number}` : name);

/** Once anyone has started, the task may not be changed or deleted. */
export const hasStarted = (places: readonly { status: TaskStatus }[]) => places.some((place) => place.status !== "PLANNED");

export interface PlaceChange<P> {
  /** The numbers of the new places: the lowest free ones. */
  add: number[];
  /** The places that go: those without an agent first, then the higher numbers. */
  remove: P[];
}

/** What a new headcount changes. */
export function placeChange<P extends { number: number; agentId: string | null }>(places: readonly P[], headcount: number): PlaceChange<P> {
  const remove = [...places]
    .sort((a, b) => Number(!!a.agentId) - Number(!!b.agentId) || b.number - a.number)
    .slice(0, Math.max(0, places.length - headcount));
  const taken = new Set(places.map((place) => place.number));
  const add: number[] = [];
  for (let number = 1; places.length + add.length < headcount; number++) if (!taken.has(number)) add.push(number);
  return { add, remove };
}

export const AD_HOC_STEPS = ["start", "finish", "back"] as const;
export type AdHocStep = (typeof AD_HOC_STEPS)[number];

/**
 * What a button does: "Kezdés" and "Kész" also record the time; a step back
 * undoes a wrong tap and records nothing. Null when the step is not possible.
 */
export function afterStep(status: TaskStatus, step: AdHocStep): { status: TaskStatus; moment: AdHocMoment | null } | null {
  if (step === "start") return status === "PLANNED" ? { status: "IN_PROGRESS", moment: "START" } : null;
  if (step === "finish") return status === "IN_PROGRESS" ? { status: "COMPLETED", moment: "END" } : null;
  if (status === "PLANNED") return null;
  return { status: status === "COMPLETED" ? "IN_PROGRESS" : "PLANNED", moment: null };
}

/** The moments that count in a status: a time recorded before a step back waits for the next one. */
export function momentsOf(status: TaskStatus): AdHocMoment[] {
  if (status === "PLANNED") return [];
  return status === "IN_PROGRESS" ? ["START"] : ["START", "END"];
}

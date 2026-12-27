import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/lib/data/rule-book";
import { dayValue } from "@/lib/data/training";
import { dispatchDayOf } from "@/lib/dispatch/day";
import { flightLabel } from "@/lib/flight";
import { BUD_STATION_ID } from "@/lib/stations";
import type { Part } from "@/lib/turnaround";

// The log of the automatic dispatcher (docs/tervek/pi-teszt.md, "Napló és
// felület"), and what a new pairing of the flights does to its assignments.

export type DispatchLogEntry = Omit<Prisma.DispatchLogCreateManyInput, "stationId" | "day">;

export async function writeDispatchLog(tx: Db, entries: readonly DispatchLogEntry[], now: Date): Promise<void> {
  if (entries.length === 0) return;
  const day = dayValue(dispatchDayOf(now));
  await tx.dispatchLog.createMany({ data: entries.map((entry) => ({ ...entry, stationId: BUD_STATION_ID, day, createdAt: now })) });
}

/**
 * Before the Ikarus refresh takes a leg away from a flight, or deletes the
 * flight (docs/tervek/pi-teszt.md, "Hogyan oszt ki", "Gépcsere"): the
 * dispatcher's own assignment on it ends, and is given out anew in its next
 * round. A flight with a locked or started one is not paired anew at all.
 */
export async function releaseForPairing(tx: Db, dropped: readonly { flightId: string; parts: readonly Part[] }[], now = new Date()): Promise<void> {
  if (dropped.length === 0) return;
  const partsOf = new Map(dropped.map((d) => [d.flightId, d.parts]));
  const tasks = await tx.task.findMany({
    where: { flightId: { in: [...partsOf.keys()] }, OR: [{ arrivalAgentId: { not: null }, arrivalLocked: false }, { departureAgentId: { not: null }, departureLocked: false }] },
    select: {
      id: true,
      flightId: true,
      arrivalAgentId: true,
      departureAgentId: true,
      arrivalLocked: true,
      departureLocked: true,
      taskType: { select: { code: true } },
      flight: { select: { inboundFlightNumber: true, outboundFlightNumber: true } },
    },
    orderBy: { id: "asc" },
  });
  const entries: DispatchLogEntry[] = [];
  for (const task of tasks) {
    const parts = partsOf.get(task.flightId)!;
    const arrival = parts.includes("ARRIVAL_PART") && !task.arrivalLocked ? task.arrivalAgentId : null;
    const departure = parts.includes("DEPARTURE_PART") && !task.departureLocked ? task.departureAgentId : null;
    const entry = { taskId: task.id, label: `${task.taskType.code} · ${flightLabel(task.flight)}`, reason: "PAIRING" as const };
    if (arrival) entries.push({ ...entry, part: "ARRIVAL_PART", fromAgentId: arrival });
    if (departure) entries.push({ ...entry, part: "DEPARTURE_PART", fromAgentId: departure });
    if (arrival || departure) {
      await tx.task.update({ where: { id: task.id }, data: { ...(arrival ? { arrivalAgentId: null } : {}), ...(departure ? { departureAgentId: null } : {}) } });
    }
  }
  await writeDispatchLog(tx, entries, now);
}

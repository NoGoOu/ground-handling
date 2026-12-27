import type { Prisma } from "@/generated/prisma/client";
import { adHocWindow } from "@/lib/adhoc";
import { prisma } from "@/lib/db";
import { MAX_TRAVEL_MINUTES } from "@/lib/validation/shift";
import { windowsOverlap, type OccupancyWindow, type TimeWindow } from "@/lib/turnaround";

// Data side of the tasks not tied to a flight (docs/tervek/adhoc-feladatok.md).
// The rules are pure (lib/adhoc); this file loads and saves. A deleted task is
// never listed.

const person = { select: { id: true, name: true } } as const;

const taskInclude = {
  taskType: { select: { id: true, code: true, name: true } },
  createdBy: person,
  flight: { select: { id: true, inboundFlightNumber: true, outboundFlightNumber: true } },
  requirements: { select: { qualification: { select: { id: true, code: true, name: true, active: true } } } },
  places: {
    include: { agent: person, records: { include: { recordedBy: person, updatedBy: person } } },
    orderBy: { number: "asc" },
  },
} as const satisfies Prisma.AdHocTaskInclude;

type AdHocRow = Prisma.AdHocTaskGetPayload<{ include: typeof taskInclude }>;
export type AdHocTaskView = AdHocRow & { window: OccupancyWindow };
export type AdHocPlaceView = AdHocRow["places"][number];

const withWindow = (task: AdHocRow): AdHocTaskView => ({ ...task, window: adHocWindow(task) });

/** The tasks whose occupancy window touches the time span, in time order; with `agentId`, those the agent has a place on. */
export async function listAdHocTasks(span: TimeWindow, agentId?: string): Promise<AdHocTaskView[]> {
  // The travel is not in the query, only its limit.
  const reach = MAX_TRAVEL_MINUTES * 60_000;
  const tasks = await prisma.adHocTask.findMany({
    where: {
      deletedAt: null,
      start: { lt: new Date(span.end.getTime() + reach) },
      end: { gt: new Date(span.start.getTime() - reach) },
      ...(agentId ? { places: { some: { agentId } } } : {}),
    },
    include: taskInclude,
    orderBy: [{ start: "asc" }, { end: "asc" }, { id: "asc" }],
  });
  return tasks.map(withWindow).filter((task) => windowsOverlap(task.window, span));
}

export async function getAdHocTask(id: string): Promise<AdHocTaskView | null> {
  const task = await prisma.adHocTask.findFirst({ where: { id, deletedAt: null }, include: taskInclude });
  return task && withWindow(task);
}

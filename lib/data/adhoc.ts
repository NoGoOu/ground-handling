import { Prisma, type AdHocMoment } from "@/generated/prisma/client";
import { adHocWindow, afterStep, hasStarted, placeChange, type AdHocStep } from "@/lib/adhoc";
import { prisma } from "@/lib/db";
import { flightLabel } from "@/lib/flight";
import { localDayRange } from "@/lib/time";
import { truncateToMinute, windowsOverlap, type OccupancyWindow, type TimeWindow } from "@/lib/turnaround";
import type { AdHocInput } from "@/lib/validation/adhoc";
import { MAX_TRAVEL_MINUTES } from "@/lib/validation/shift";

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

/** The flights of the day, to choose the related one from; with `selected`, that one whatever its day. */
export async function listFlightChoices(localDate: string, selected: string | null) {
  const { start, end } = localDayRange(localDate);
  const day = { gte: start, lt: end };
  const flights = await prisma.flight.findMany({
    where: { OR: [{ sta: day }, { std: day }, ...(selected ? [{ id: selected }] : [])] },
    select: { id: true, inboundFlightNumber: true, outboundFlightNumber: true, sta: true, std: true },
  });
  return flights
    .map((flight) => ({ id: flight.id, label: flightLabel(flight), at: (flight.sta ?? flight.std)! }))
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.label.localeCompare(b.label));
}

export async function listAdHocEvents(taskId: string) {
  return prisma.adHocEvent.findMany({
    where: { taskId },
    include: { createdBy: person, fromAgent: person, toAgent: person },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

type Tx = Prisma.TransactionClient;

/** The changes of one task wait for each other: whether it has started is asked under the lock. */
async function lockTask(tx: Tx, id: string): Promise<AdHocRow | null> {
  await tx.$queryRaw`SELECT "id" FROM "AdHocTask" WHERE "id" = ${id} FOR UPDATE`;
  return tx.adHocTask.findFirst({ where: { id, deletedAt: null }, include: taskInclude });
}

const fieldsOf = (input: AdHocInput) => ({
  name: input.name,
  description: input.description,
  taskTypeId: input.taskTypeId,
  start: input.start,
  end: input.end,
  travelBeforeMinutes: input.travelBeforeMinutes,
  travelAfterMinutes: input.travelAfterMinutes,
  location: input.location,
  flightId: input.flightId,
});

/** A task type, flight or qualification that is gone since the form was opened. */
const isMissingReference = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";

/** Makes the task with its places; the agent, when given, takes the first. */
export async function createAdHocTask(input: AdHocInput, userId: string): Promise<string | "reference"> {
  try {
    const task = await prisma.adHocTask.create({
      data: {
        ...fieldsOf(input),
        createdById: userId,
        places: { create: placeChange([], input.headcount).add.map((number) => ({ number, agentId: number === 1 ? input.agentId : null, locked: number === 1 && !!input.agentId })) },
        requirements: { create: input.requires.map((qualificationId) => ({ qualificationId })) },
        events: {
          create: [
            { kind: "CREATED", createdById: userId },
            ...(input.agentId ? [{ kind: "ASSIGNED" as const, placeNumber: 1, toAgentId: input.agentId, createdById: userId }] : []),
          ],
        },
      },
      select: { id: true },
    });
    return task.id;
  } catch (error) {
    if (isMissingReference(error)) return "reference";
    throw error;
  }
}

/** What the log keeps of a task, as text; times as ISO. */
export type AdHocLogged = Record<
  "name" | "description" | "taskType" | "start" | "end" | "travelBeforeMinutes" | "travelAfterMinutes" | "headcount" | "location" | "flight" | "requires",
  string | null
>;

const loggedOf = (task: AdHocRow): AdHocLogged => ({
  name: task.name,
  description: task.description,
  taskType: task.taskType.code,
  start: task.start.toISOString(),
  end: task.end.toISOString(),
  travelBeforeMinutes: String(task.travelBeforeMinutes),
  travelAfterMinutes: String(task.travelAfterMinutes),
  headcount: String(task.places.length),
  location: task.location,
  flight: task.flight && flightLabel(task.flight),
  requires:
    task.requirements
      .map((r) => r.qualification.code)
      .sort()
      .join(", ") || null,
});

export type AdHocUpdate = "saved" | "unchanged" | "notFound" | "started" | "reference" | { losing: string[] };

/**
 * Changes a task nobody has started. With a smaller headcount the free places
 * go first; when someone would lose theirs, it only names them until `confirmed`.
 */
export async function updateAdHocTask(id: string, input: AdHocInput, userId: string, confirmed: boolean): Promise<AdHocUpdate> {
  try {
    return await prisma.$transaction(async (tx) => {
      const before = await lockTask(tx, id);
      if (!before) return "notFound";
      if (hasStarted(before.places)) return "started";
      const { add, remove } = placeChange(before.places, input.headcount);
      const losing = remove.filter((place) => place.agent);
      if (losing.length > 0 && !confirmed) return { losing: losing.map((place) => place.agent!.name) };

      await tx.adHocPlace.deleteMany({ where: { id: { in: remove.map((place) => place.id) } } });
      const after = await tx.adHocTask.update({
        where: { id },
        data: {
          ...fieldsOf(input),
          places: { create: add.map((number) => ({ number })) },
          requirements: { deleteMany: {}, create: input.requires.map((qualificationId) => ({ qualificationId })) },
        },
        include: taskInclude,
      });
      const [was, is] = [loggedOf(before), loggedOf(after)];
      const changes = Object.fromEntries((Object.keys(was) as (keyof AdHocLogged)[]).filter((key) => was[key] !== is[key]).map((key) => [key, [was[key], is[key]]]));
      if (Object.keys(changes).length === 0) return "unchanged";
      await tx.adHocEvent.createMany({
        data: [
          ...losing.map((place) => ({ taskId: id, kind: "ASSIGNED" as const, placeNumber: place.number, fromAgentId: place.agentId, createdById: userId })),
          { taskId: id, kind: "CHANGED" as const, changes, createdById: userId },
        ],
      });
      return "saved";
    });
  } catch (error) {
    if (isMissingReference(error)) return "reference";
    throw error;
  }
}

/** Deletes a task nobody has started: only its log stays. */
export async function deleteAdHocTask(id: string, userId: string): Promise<"deleted" | "notFound" | "started"> {
  return prisma.$transaction(async (tx) => {
    const task = await lockTask(tx, id);
    if (!task) return "notFound";
    if (hasStarted(task.places)) return "started";
    await tx.adHocTask.update({ where: { id }, data: { deletedAt: new Date() } });
    await tx.adHocEvent.create({ data: { taskId: id, kind: "DELETED", createdById: userId } });
    return "deleted";
  });
}

/** The task of a place; null when the task is deleted. */
export async function getAdHocPlace(placeId: string): Promise<{ task: AdHocTaskView; place: AdHocPlaceView } | null> {
  const found = await prisma.adHocPlace.findUnique({ where: { id: placeId }, select: { taskId: true } });
  const task = found && (await getAdHocTask(found.taskId));
  const place = task?.places.find((p) => p.id === placeId);
  return task && place ? { task, place } : null;
}

/** Gives the place to the agent, or to nobody. Two places of a task are for two people. */
export async function assignAdHocPlace(placeId: string, agentId: string | null, userId: string): Promise<"saved" | "notFound" | "sameTask"> {
  const found = await prisma.adHocPlace.findUnique({ where: { id: placeId }, select: { taskId: true } });
  if (!found) return "notFound";
  return prisma.$transaction(async (tx) => {
    const task = await lockTask(tx, found.taskId);
    const place = task?.places.find((p) => p.id === placeId);
    if (!task || !place) return "notFound";
    if (place.agentId === agentId) return "saved";
    if (agentId && task.places.some((p) => p.agentId === agentId)) return "sameTask";
    await tx.adHocPlace.update({ where: { id: placeId }, data: { agentId, locked: !!agentId } });
    await tx.adHocEvent.create({
      data: { taskId: task.id, kind: "ASSIGNED", placeNumber: place.number, fromAgentId: place.agentId, toAgentId: agentId, createdById: userId },
    });
    return "saved";
  });
}

/** Whether the automatic dispatcher leaves the place alone (docs/tervek/pi-teszt.md, "Mihez nyúlhat"). */
export async function setAdHocLock(placeId: string, locked: boolean): Promise<void> {
  await prisma.adHocPlace.update({ where: { id: placeId }, data: { locked } });
}

type RecordWrite = { placeId: string; moment: AdHocMoment; actualTime: Date; userId: string };

/** The one record of the moment: made, or corrected. */
async function writeRecord(tx: Tx, { placeId, moment, actualTime, userId }: RecordWrite) {
  await tx.adHocRecord.upsert({
    where: { placeId_moment: { placeId, moment } },
    create: { placeId, moment, actualTime, recordedById: userId },
    update: { actualTime, updatedById: userId, updatedAt: new Date() },
  });
}

/** "Kezdés", "Kész" and a step back; "stale" when the place is not in the status the button was shown for. */
export async function stepAdHocPlace(placeId: string, step: AdHocStep, userId: string, now: Date): Promise<"saved" | "notFound" | "stale"> {
  const found = await prisma.adHocPlace.findUnique({ where: { id: placeId }, select: { taskId: true } });
  if (!found) return "notFound";
  return prisma.$transaction(async (tx) => {
    const task = await lockTask(tx, found.taskId);
    const place = task?.places.find((p) => p.id === placeId);
    if (!place) return "notFound";
    const next = afterStep(place.status, step);
    if (!next) return "stale";
    await tx.adHocPlace.update({ where: { id: placeId }, data: { status: next.status } });
    if (next.moment) await writeRecord(tx, { placeId, moment: next.moment, actualTime: truncateToMinute(now), userId });
    return "saved";
  });
}

/** Corrects a recorded time. */
export async function correctAdHocRecord(write: RecordWrite): Promise<void> {
  await prisma.$transaction((tx) => writeRecord(tx, { ...write, actualTime: truncateToMinute(write.actualTime) }));
}

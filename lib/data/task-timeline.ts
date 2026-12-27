import { Prisma } from "@/generated/prisma/client";
import type { TaskView } from "@/lib/data/tasks";
import { prisma } from "@/lib/db";
import type { TaskTimelineData } from "@/lib/timeline/display";
import { describeEnd, endStamp, endText, ownEndsSchema, ownFrom, readEnd, readOwnSegments, toDefs, type OwnEnd, type OwnSegment } from "@/lib/timeline/own";
import { plannedEndAt, planSegments, toSegmentDef, type SegmentDef } from "@/lib/timeline/segments";

// The segments of one flight's task (docs/spec/feladat-idovonal.md,
// "Egy járat szakaszai"): the template's, or its own once one was set by hand.

const source = {
  segments: true,
  status: true,
  template: { select: { milestones: { select: { id: true, code: true, name: true } }, segments: { orderBy: { order: "asc" } } } },
} satisfies Prisma.TaskSelect;

type Source = Prisma.TaskGetPayload<{ select: typeof source }>;

const ownOf = (task: Source): OwnSegment[] => readOwnSegments(task.segments) ?? ownFrom(task.template.segments.map(toSegmentDef), task.template.milestones);

/** As they count now; a completed task has those of its snapshot instead. */
export async function loadTaskSegments(taskId: string): Promise<SegmentDef[]> {
  const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId }, select: source });
  return toDefs(ownOf(task), task.template.milestones);
}

/** The timeline as the views show it ("Hol látszik"); null when the task has no segments. */
export async function loadTaskTimeline(task: TaskView): Promise<TaskTimelineData | null> {
  const { timeline } = task;
  const windows = planSegments(timeline, task.frozen ? task.frozenSegments : await loadTaskSegments(task.id));
  if (windows.every((w) => w.segments.length === 0)) return null;
  return {
    windows,
    arrivalAnchor: timeline.arrivalAnchor,
    departureAnchor: timeline.departureAnchor,
    completed: task.status === "COMPLETED",
  };
}

/** An end in the form that sets it. */
export interface EndField {
  text: string;
  /** The milestone that gives the time when nothing is typed. */
  milestone: string | null;
  stamp: string;
}

export interface TimelineEditing {
  /** The task has segments of its own. */
  own: boolean;
  /** By the segment's id. */
  fields: Record<string, { start: EndField; end: EndField }>;
}

/** What the form needs of an open task. */
export async function loadTimelineEditing(taskId: string, day: string): Promise<TimelineEditing> {
  const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId }, select: source });
  const names = new Map(task.template.milestones.map((m) => [m.code, m.name]));
  const field = (end: OwnEnd): EndField => ({
    text: endText(end, day),
    milestone: end.milestoneCode ? (names.get(end.milestoneCode) ?? null) : null,
    stamp: endStamp(end),
  });
  return {
    own: readOwnSegments(task.segments) !== null,
    fields: Object.fromEntries(ownOf(task).map((s) => [s.id, { start: field(s.start), end: field(s.end) }])),
  };
}

export interface TimelineChange {
  id: string;
  /** Null when the task went back to its template's segments. */
  segment: string | null;
  start: { from: string; to: string } | null;
  end: { from: string; to: string } | null;
  by: string;
  at: Date;
}

/** The log, the newest first. */
export async function listTimelineChanges(task: TaskView, day: string): Promise<TimelineChange[]> {
  const rows = await prisma.taskTimelineChange.findMany({
    where: { taskId: task.id },
    include: { createdBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const names = new Map(task.milestones.map((m) => [m.code, m.name]));
  return rows.map((row) => {
    const before = ownEndsSchema.safeParse(row.before).data;
    const after = ownEndsSchema.safeParse(row.after).data;
    const side = (key: "start" | "end") =>
      before && after && endStamp(before[key]) !== endStamp(after[key])
        ? { from: describeEnd(before[key], names, day), to: describeEnd(after[key], names, day) }
        : null;
    return { id: row.id, segment: row.segmentName, start: side("start"), end: side("end"), by: row.createdBy.name, at: row.createdAt };
  });
}

export type SetOutcome = "saved" | "unchanged" | "completed" | "conflict" | "time" | "order";

/** The task's row is locked, so that two saves do not lose each other. */
async function locked<T>(taskId: string, body: (tx: Prisma.TransactionClient, task: Source) => Promise<T>): Promise<T | "completed"> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Task" WHERE "id" = ${taskId} FOR UPDATE`;
    const task = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: source });
    return task.status === "COMPLETED" ? "completed" : body(tx, task);
  });
}

const json = (value: unknown) => value as Prisma.InputJsonValue;

/**
 * Sets the two ends of a segment on this flight only; the template and the
 * occupancy stay. The stamps are those of the ends the form was opened with.
 */
export async function setSegmentTimes(
  view: TaskView,
  segmentId: string,
  typed: { start: string; end: string; startStamp: string; endStamp: string },
  day: string,
  userId: string,
): Promise<SetOutcome> {
  return locked(view.id, async (tx, task) => {
    const segments = ownOf(task);
    const segment = segments.find((s) => s.id === segmentId);
    if (!segment || endStamp(segment.start) !== typed.startStamp || endStamp(segment.end) !== typed.endStamp) return "conflict";
    const start = readEnd(typed.start, segment.start, segment.case, view.timeline, day);
    const end = readEnd(typed.end, segment.end, segment.case, view.timeline, day);
    if (!start || !end) return "time";
    if (endStamp(start) === typed.startStamp && endStamp(end) === typed.endStamp) return "unchanged";

    const set = { ...segment, start, end };
    const [def] = toDefs([set], task.template.milestones);
    if (plannedEndAt(view.timeline, def.end) < plannedEndAt(view.timeline, def.start)) return "order";
    await tx.task.update({ where: { id: view.id }, data: { segments: json(segments.map((s) => (s === segment ? set : s))) } });
    await tx.taskTimelineChange.create({
      data: {
        taskId: view.id,
        segmentName: segment.name,
        before: json({ start: segment.start, end: segment.end }),
        after: json({ start, end }),
        createdById: userId,
      },
    });
    return "saved";
  });
}

/** The template's segments again. */
export async function resetSegments(taskId: string, userId: string): Promise<SetOutcome> {
  return locked(taskId, async (tx, task) => {
    if (task.segments === null) return "unchanged";
    await tx.task.update({ where: { id: taskId }, data: { segments: Prisma.DbNull } });
    await tx.taskTimelineChange.create({ data: { taskId, createdById: userId } });
    return "saved";
  });
}

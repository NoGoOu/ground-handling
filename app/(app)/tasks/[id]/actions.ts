"use server";

import { refresh } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { TaskStatus } from "@/generated/prisma/enums";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { addDelayRecord, removeDelayRecord } from "@/lib/data/delays";
import { currentSlots } from "@/lib/data/slots";
import { slotDelay } from "@/lib/telex/slot";
import { flightPartAgents, getTaskView, taskAssignment, type TaskView } from "@/lib/data/tasks";
import { loadTaskSegments, resetSegments, setSegmentTimes, type SetOutcome } from "@/lib/data/task-timeline";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canChangeTaskStatus, canManageFlights, canRecordDelayCodes, canRecordMilestone, canViewTask, traineeOfPart } from "@/lib/permissions";
import { templateSnapshotJson } from "@/lib/snapshot";
import { dayAnchors } from "@/lib/flight-day";
import { parseLocalDateTime, toLocalDate } from "@/lib/time";
import { hasPart, isPartCancelled, truncateToMinute } from "@/lib/turnaround";
import { DELAY_RECORD_FIELDS, delayRecordSchema } from "@/lib/validation/delay-code";
import { fieldErrors, formValues } from "@/lib/validation/form";

// Bound arguments (task, milestone, status) come from the client, so each one is
// checked here against the database and the permission rules.

const t = messages.task;

async function loadTask(taskId: string): Promise<TaskView> {
  const task = await getTaskView(taskId);
  if (!task) throw new ActionError(messages.errors.notFound);
  return task;
}

/** Time rule 6: a warning (never a block) when the saved time breaks the milestone order. */
function orderWarning(task: TaskView, milestoneId: string): string | undefined {
  const involved = new Set<string>();
  for (const row of task.timeline.rows) {
    if (row.milestone.id === milestoneId) row.orderConflictIds.forEach((id) => involved.add(id));
    else if (row.orderConflictIds.includes(milestoneId)) involved.add(row.milestone.id);
  }
  if (involved.size === 0) return undefined;
  const names = task.milestones.filter((m) => involved.has(m.id)).map((m) => m.name);
  return fmt(t.orderWarningSaved, { names: names.join(", ") });
}

async function saveMilestoneTime(taskId: string, milestoneId: string, time: Date): Promise<ActionResult> {
  const user = await actionUser();
  const task = await loadTask(taskId);
  const milestone = task.milestones.find((m) => m.id === milestoneId);
  if (!milestone) throw new ActionError(messages.errors.notFound);
  // Time rule 11: the milestones of a missing part do not exist for this flight.
  if (!hasPart(task.timeline.kind, milestone.part)) throw new ActionError(messages.assignment.missingPart);
  // A cancelled part is not worked, so there is nothing to record on it.
  if (isPartCancelled(task.flight, milestone.part)) throw new ActionError(messages.delay.errors.cancelled);

  const existing = await prisma.milestoneRecord.findUnique({
    where: { taskId_milestoneDefinitionId: { taskId, milestoneDefinitionId: milestoneId } },
    select: { id: true, recordedById: true, byTrainee: true },
  });
  const assignment = taskAssignment(task);
  if (!canRecordMilestone(user, assignment, milestone.part, existing)) {
    throw new ActionError(messages.errors.forbidden);
  }
  // The trainee's records are marked as theirs (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
  const asTrainee = traineeOfPart(assignment, milestone.part) === user.id;

  // Time rule 10: minute precision, seconds cut off.
  const actualTime = truncateToMinute(time);
  try {
    await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.milestoneRecord.update({
          where: { id: existing.id },
          data: { actualTime, updatedById: user.id, updatedAt: new Date(), updatedByTrainee: asTrainee },
        });
      } else {
        await tx.milestoneRecord.create({
          data: { taskId, milestoneDefinitionId: milestoneId, actualTime, recordedById: user.id, byTrainee: asTrainee },
        });
      }
      // The first recording starts the task.
      await tx.task.updateMany({ where: { id: taskId, status: "PLANNED" }, data: { status: "IN_PROGRESS" } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new ActionError(t.conflict);
      if (error.code === "P2003") throw new ActionError(t.milestoneGone);
    }
    throw error;
  }

  refresh();
  return { ok: true, warning: orderWarning(await loadTask(taskId), milestoneId) };
}

export async function recordNow(taskId: string, milestoneId: string): Promise<ActionResult> {
  return runAction(() => saveMilestoneTime(taskId, milestoneId, new Date()));
}

export async function setMilestoneTime(
  taskId: string,
  milestoneId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const value = formData.get("time");
    const time = typeof value === "string" ? parseLocalDateTime(value) : null;
    if (!time) throw new ActionError(t.invalidTime);
    return saveMilestoneTime(taskId, milestoneId, time);
  });
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return Object.values(TaskStatus).includes(value as TaskStatus);
}

export async function changeStatus(
  taskId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const status = formData.get("status");
    if (!isTaskStatus(status)) throw new ActionError(messages.errors.invalidInput);
    const user = await actionUser();
    const task = await loadTask(taskId);
    if (!canChangeTaskStatus(user, taskAssignment(task))) throw new ActionError(messages.errors.forbidden);
    if (task.status === status) return;

    // Completing freezes the template; reopening goes back to the live template
    // (docs/spec/jaratok.md, "Sablon és mérföldkövek").
    const templateSnapshot =
      status === "COMPLETED"
        ? templateSnapshotJson({
            ...task.params,
            milestones: task.milestones,
            parts: task.templateParts,
            segments: await loadTaskSegments(taskId),
          })
        : Prisma.DbNull;
    await prisma.task.update({ where: { id: taskId }, data: { status, templateSnapshot } });
    refresh();

    if (status === "COMPLETED") {
      const missing = task.timeline.rows.filter((r) => r.milestone.required && !r.actual);
      if (missing.length > 0) {
        return { ok: true, warning: fmt(t.missingOnComplete, { names: missing.map((r) => r.milestone.name).join(", ") }) };
      }
    }
  });
}

/** Whoever may change the flight sets its segments (docs/spec/feladat-idovonal.md, "Egy járat szakaszai"). */
async function timelineActor(taskId: string) {
  const user = await actionUser(canManageFlights);
  const task = await loadTask(taskId);
  if (!canViewTask(user, taskAssignment(task))) throw new ActionError(messages.errors.forbidden);
  return { user, task };
}

function timelineResult(outcome: SetOutcome): void {
  const { errors, own } = messages.timeline;
  if (outcome === "time") throw new ActionError(errors.time);
  if (outcome !== "saved" && outcome !== "unchanged") throw new ActionError(own.errors[outcome]);
  refresh();
}

export async function setSegment(taskId: string, segmentId: string, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, task } = await timelineActor(taskId);
    const typed = formValues(formData, ["start", "end", "startStamp", "endStamp"] as const);
    timelineResult(await setSegmentTimes(task, segmentId, typed, toLocalDate(dayAnchors(task.timeline).order), user.id));
  });
}

export async function resetTimeline(taskId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await timelineActor(taskId);
    timelineResult(await resetSegments(taskId, user.id));
  });
}

/**
 * Delay codes of the task's flight (docs/spec/uzenetek.md, "Késéskód"): whoever
 * manages flights, or records on its departure part.
 */
async function delayActor(flightId: string) {
  const user = await actionUser();
  const { departure } = await flightPartAgents(flightId);
  if (!canRecordDelayCodes(user, departure)) throw new ActionError(messages.errors.forbidden);
  return user;
}

export async function addDelayCode(flightId: string, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await delayActor(flightId);
    const parsed = delayRecordSchema.safeParse(formValues(formData, DELAY_RECORD_FIELDS));
    if (!parsed.success) throw new ActionError(Object.values(fieldErrors(parsed.error))[0] ?? messages.errors.invalidInput);
    // By hand, only a code of the table.
    const known = await prisma.delayCode.findFirst({ where: { code: parsed.data.code, active: true } });
    if (!known) throw new ActionError(messages.delayRecords.unknownCode);
    if (!(await addDelayRecord(flightId, parsed.data.code, parsed.data.minutes, user.id))) {
      throw new ActionError(messages.delayRecords.cancelled);
    }
    refresh();
  });
}

export async function removeDelayCode(recordId: string): Promise<ActionResult> {
  return runAction(async () => {
    const record = await prisma.delayRecord.findUnique({ where: { id: recordId }, select: { flightId: true } });
    if (!record) throw new ActionError(messages.errors.notFound);
    const user = await delayActor(record.flightId);
    if (!(await removeDelayRecord(recordId, user.id))) throw new ActionError(messages.errors.notFound);
    refresh();
  });
}

/** Adds the delay code the slot gives (docs/spec/uzenetek.md, "Slotüzenetek (SAM, SRM)": offered, never automatic). */
export async function addSlotDelayCode(flightId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await delayActor(flightId);
    const flight = await prisma.flight.findUnique({ where: { id: flightId }, select: { std: true } });
    const slot = (await currentSlots([flightId])).get(flightId);
    const offer = slot ? slotDelay(slot, flight?.std ?? null) : null;
    if (!offer?.code) throw new ActionError(messages.errors.notFound);
    const known = await prisma.delayCode.findFirst({ where: { code: offer.code, active: true } });
    if (!known) throw new ActionError(messages.delayRecords.unknownCode);
    if (!(await addDelayRecord(flightId, offer.code, offer.minutes, user.id))) throw new ActionError(messages.delayRecords.cancelled);
    refresh();
  });
}

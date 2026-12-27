"use server";

import { refresh } from "next/cache";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { assignmentUpdate } from "@/lib/board";
import { describeBoxConflicts, getBoardForDay } from "@/lib/data/board";
import { applyTaskRules } from "@/lib/data/task-rules";
import { mentorWarnings } from "@/lib/data/ojt";
import { loadTaskTimeline } from "@/lib/data/task-timeline";
import { getTaskView, taskAssignment } from "@/lib/data/tasks";
import { findAssignableAgent } from "@/lib/data/users";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTasks, canAssignToAgent, canViewBoard, canViewTask } from "@/lib/permissions";
import { withoutRecords, type TaskTimelineData } from "@/lib/timeline/display";
import type { Part } from "@/lib/turnaround";

// Dropping a box on a lane. Conflicts only warn, they never block
// (docs/spec/beosztas.md, "Kiosztás és ütközés").

const t = messages.board;

function isPart(value: unknown): value is Part | "WHOLE" {
  return value === "WHOLE" || value === "ARRIVAL_PART" || value === "DEPARTURE_PART";
}

/** The conflicts of one box after the change, as a warning message. */
async function conflictWarning(localDate: string, boxId: string): Promise<string | undefined> {
  const board = await getBoardForDay(localDate);
  const box = board.lanes.flatMap((lane) => lane.boxes).find((candidate) => candidate.id === boxId);
  if (!box || box.conflicts.length === 0) return undefined;
  const reasons = describeBoxConflicts(box);
  return fmt(t.conflictWarning, { reasons });
}

export interface BoxTimeline {
  /** The user may open the task too; without that only the plan is shown. */
  canOpen: boolean;
  /** Only the box's own window; null when there are no segments. */
  timeline: TaskTimelineData | null;
}

/** The timeline of the box that was opened (docs/tervek/feladat-idovonal.md, "Hol látszik"). */
export async function loadBoxTimeline(taskId: string, part: string): Promise<BoxTimeline> {
  const user = await actionUser(canViewBoard);
  const task = typeof taskId === "string" ? await getTaskView(taskId) : null;
  if (!task) throw new ActionError(messages.errors.notFound);
  const canOpen = canViewTask(user, taskAssignment(task));
  const data = await loadTaskTimeline(task);
  const windows = data?.windows.filter(({ window, segments }) => window.part === part && segments.length > 0) ?? [];
  if (!data || windows.length === 0) return { canOpen, timeline: null };
  return { canOpen, timeline: { ...data, windows: canOpen ? windows : withoutRecords(windows) } };
}

export async function assignBox(localDate: string, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canAssignTasks);

    const taskId = formData.get("taskId");
    const part = formData.get("part");
    const rawAgentId = formData.get("agentId");
    if (typeof taskId !== "string" || !isPart(part)) throw new ActionError(messages.errors.invalidInput);

    const task = await getTaskView(taskId);
    if (!task) throw new ActionError(messages.errors.notFound);

    let agentId: string | null = null;
    if (typeof rawAgentId === "string" && rawAgentId !== "") {
      const agent = await findAssignableAgent(rawAgentId);
      if (!agent) throw new ActionError(messages.assignment.invalidAgent);
      agentId = agent.id;
    }

    // Assigning has to stay inside the actor's scope.
    const actor = await actionUser(canAssignTasks);
    if (!canAssignToAgent(actor, agentId)) throw new ActionError(messages.errors.forbidden);

    const update = assignmentUpdate(part, task.timeline.shape.type, agentId, {
      arrivalAgentId: task.arrivalAgent?.id ?? null,
      departureAgentId: task.departureAgent?.id ?? null,
    });
    await prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id: taskId }, data: update });
      await applyTaskRules(tx, [task.flight.id]);
    });
    refresh();

    // A trainee on a part whose new agent may not mentor (docs/spec/kepzes.md,
    // "On the job gyakorlás (OJT)").
    const updated = await getTaskView(taskId);
    const mentor = updated ? await mentorWarnings(updated, taskAssignment(updated)) : [];
    const conflicts = agentId ? await conflictWarning(localDate, `${taskId}:${part}`) : undefined;
    const warnings = [...(conflicts ? [conflicts] : []), ...mentor];
    return { ok: true, warning: warnings.length > 0 ? warnings.join(" · ") : undefined };
  });
}

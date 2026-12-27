import { BUD_STATION_ID } from "@/lib/stations";
import type { Prisma } from "@/generated/prisma/client";
import { listPublicationsInRange } from "@/lib/data/publications";
import { listRosterAgents } from "@/lib/data/shifts";
import { getTaskView, listTaskViewsForDay, taskLabel, type TaskView } from "@/lib/data/tasks";
import { applyTaskRules } from "@/lib/data/task-rules";
import { describeShortfalls, loadQualificationContext, type QualificationContext } from "@/lib/data/training";
import { markHandPlanned } from "@/lib/data/hand-planned";
import { prisma } from "@/lib/db";
import { locksAfter } from "@/lib/dispatch/locks";
import { flightLabel } from "@/lib/flight";
import { messages } from "@/lib/messages";
import { planDay } from "@/lib/planning/balance";
import { draftConflicts, draftPlan, type DraftConflict } from "@/lib/planning/draft";
import { windowsOfDay, type PlanWindow, type WindowPart } from "@/lib/planning/input";
import {
  DEFAULT_PLANNING_SETTINGS,
  pickSettings,
  settingsFromJson,
  type PlanningSettings,
} from "@/lib/planning/settings";
import type { TakeoverItem, TakeoverResult, TakeoverTask } from "@/lib/planning/takeover";
import { itemWindow, planDayView, type PlanDayView } from "@/lib/planning/view";
import { dayStaffing } from "@/lib/planning/staffing";
import { usableOn, windowRequirement } from "@/lib/qualifications";
import { addDays, localDayRange } from "@/lib/time";
import { hasPart } from "@/lib/turnaround";

// Data side of the planner view (docs/spec/tervezo.md). The calculations are pure
// (lib/planning); this file only loads and saves.

/** Every Budapest day from start to end, both included. */
export function daysOf(start: string, end: string): string[] {
  const days: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * The tasks whose windows may start in the period. A window starts before its
 * anchor, so a task shows on the list of the window's day or the day after;
 * the lists of the period and the following day hold every one of them.
 */
export async function listPlanningTasks(start: string, end: string): Promise<TaskView[]> {
  const byId = new Map<string, TaskView>();
  for (const day of daysOf(start, addDays(end, 1))) {
    for (const task of await listTaskViewsForDay(day)) byId.set(task.id, task);
  }
  return [...byId.values()];
}

/** The input of each day of the period (docs/spec/tervezo.md, "Folyamat" 2). */
export function windowsByDay(
  tasks: readonly TaskView[],
  days: readonly string[],
  context?: QualificationContext,
): Map<string, PlanWindow[]> {
  const planning = tasks.map((task) => ({
    id: task.id,
    flightId: task.flight.id,
    windows: task.timeline.shape.windows,
    // What each window needs (docs/spec/tervezo.md, "Jogosítások a
    // tervezőben"), when the qualifications are loaded.
    ...(context
      ? {
          requires: (part: WindowPart) =>
            windowRequirement(context.requirementsOf(task), part),
        }
      : {}),
  }));
  return new Map(days.map((day) => [day, windowsOfDay(planning, day)]));
}

/**
 * The station's planning settings (docs/tervek/14-tobb-allomas.md; BUD for
 * now), and the segment type the draft shifts get.
 */
export async function getPlanningSettings(): Promise<{ settings: PlanningSettings; segmentTypeId: string | null }> {
  const row = await prisma.planningSetting.findUnique({ where: { stationId: BUD_STATION_ID } });
  return row
    ? { settings: pickSettings(row), segmentTypeId: row.segmentTypeId }
    : { settings: DEFAULT_PLANNING_SETTINGS, segmentTypeId: null };
}

/** Segment types a saved shift may get: active and operative. */
export async function listShiftSegmentTypes() {
  return prisma.segmentType.findMany({
    where: { active: true, operative: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

const dateValue = (day: string) => new Date(`${day}T00:00:00Z`);
const dayText = (date: Date) => date.toISOString().slice(0, 10);

/** Plans, newest first. */
export async function listPlans() {
  const plans = await prisma.plan.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      createdBy: { select: { name: true } },
      _count: { select: { days: true } },
    },
  });
  return plans.map((plan) => ({ ...plan, start: dayText(plan.startDate), end: dayText(plan.endDate) }));
}

export async function getPlan(id: string) {
  const plan = await prisma.plan.findUnique({
    where: { id },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      createdBy: { select: { name: true } },
      days: { select: { date: true }, orderBy: { date: "asc" } },
    },
  });
  return plan && { ...plan, start: dayText(plan.startDate), end: dayText(plan.endDate), days: plan.days.map((d) => dayText(d.date)) };
}

/**
 * Calculates the given days of a plan with today's settings and windows. A
 * day's positions, names and manual moves are replaced; the day itself stays,
 * so the draft shifts saved from it remain linked (the next save replaces them).
 */
export async function calculatePlanDays(planId: string, days: readonly string[]): Promise<void> {
  if (days.length === 0) return;
  const sorted = [...days].sort();
  const { settings } = await getPlanningSettings();
  // The requirements of the windows and the candidates (docs/spec/tervezo.md,
  // "Jogosítások a tervezőben"): the active agents.
  const [context, agents] = await Promise.all([loadQualificationContext(null), listRosterAgents(null)]);
  const byDay = windowsByDay(await listPlanningTasks(sorted[0], sorted.at(-1)!), sorted, context);
  const calculatedAt = new Date();
  for (const day of sorted) {
    const staffing = { agents: agents.map((agent) => usableOn(context.recordsOf(agent.id), day)) };
    const positions = planDay(byDay.get(day) ?? [], settings, staffing);
    const copy = settings as unknown as Prisma.InputJsonValue;
    await prisma.$transaction(async (tx) => {
      const { id: dayId } = await tx.planDay.upsert({
        where: { planId_date: { planId, date: dateValue(day) } },
        create: { planId, date: dateValue(day), settings: copy, calculatedAt },
        update: { settings: copy, calculatedAt },
        select: { id: true },
      });
      await tx.planPosition.deleteMany({ where: { dayId } });
      for (const [index, windows] of positions.entries()) {
        const { id: positionId } = await tx.planPosition.create({
          data: { dayId, number: index + 1 },
          select: { id: true },
        });
        await tx.planItem.createMany({
          data: windows.map((w) => ({ dayId, positionId, taskId: w.taskId, part: w.part, start: w.start, end: w.end })),
        });
      }
    });
  }
}

export async function createPlan(userId: string, start: string, end: string): Promise<string> {
  const plan = await prisma.plan.create({
    data: { startDate: dateValue(start), endDate: dateValue(end), createdById: userId },
    select: { id: true },
  });
  await calculatePlanDays(plan.id, daysOf(start, end));
  return plan.id;
}

/**
 * Whether the day can be staffed with the current records, valid on the plan
 * day (docs/spec/tervezo.md, "Jogosítások a tervezőben"), and who fits each
 * position.
 */
export interface PlanStaffing {
  /** The numbers of the positions a best staffing leaves empty. */
  unfilled: number[];
  /** Per qualification the positions need: how many need it, how many hold it ("PRM: kell 4, van 3"). */
  perQualification: { code: string; need: number; have: number }[];
  /** Per position the agents, those who fit first; the others with what they lack. */
  candidates: Map<string, { id: string; name: string; fits: boolean; missing: string | null }[]>;
}

/** A stored plan day with what its view needs; null when the day is not in the plan. */
export async function getPlanDayView(
  planId: string,
  day: string,
): Promise<(PlanDayView & { dayId: string; calculatedAt: Date; settings: PlanningSettings; staffing: PlanStaffing }) | null> {
  const stored = await prisma.planDay.findUnique({
    where: { planId_date: { planId, date: dateValue(day) } },
    select: {
      id: true,
      settings: true,
      calculatedAt: true,
      positions: { select: { id: true, number: true, userId: true, user: { select: { name: true } } } },
      items: { select: { id: true, positionId: true, taskId: true, part: true, start: true, end: true, manual: true } },
    },
  });
  if (!stored) return null;
  const settings = settingsFromJson(stored.settings);
  const [tasks, labelled] = await Promise.all([
    listPlanningTasks(day, day),
    prisma.task.findMany({
      where: { id: { in: [...new Set(stored.items.map((item) => item.taskId))] } },
      select: {
        id: true,
        flightId: true,
        ruleId: true,
        number: true,
        rule: { select: { count: true } },
        taskType: { select: { code: true } },
        flight: { select: { airlineId: true, aircraftType: true, inboundFlightNumber: true, outboundFlightNumber: true, stand: true } },
      },
    }),
  ]);
  const current = windowsByDay(tasks, [day]).get(day) ?? [];
  const labels = new Map(
    labelled.map((task) => [
      task.id,
      { flightLabel: flightLabel(task.flight), stand: task.flight.stand ?? messages.flightForm.none, taskTypeCode: taskLabel(task) },
    ]),
  );
  const flightOf = new Map(labelled.map((task) => [task.id, task.flightId]));
  const view = planDayView({
    positions: stored.positions.map((p) => ({ id: p.id, number: p.number, userId: p.userId, userName: p.user?.name ?? null })),
    items: stored.items.map((item) => ({ ...item, flightId: flightOf.get(item.taskId) })),
    settings,
    labels,
    current,
  });

  // Staffing with the current records and requirements (docs/spec/tervezo.md,
  // "Jogosítások a tervezőben").
  const [context, agents] = await Promise.all([loadQualificationContext(null), listRosterAgents(null)]);
  const taskOf = new Map(labelled.map((task) => [task.id, task]));
  const laneNeeds = view.lanes.map((lane) =>
    [
      ...new Set(
        lane.boxes.flatMap((box) => {
          const task = taskOf.get(box.taskId);
          return task ? windowRequirement(context.requirementsOf(task), box.part) : [];
        }),
      ),
    ].sort(),
  );
  // On the plan day (docs/spec/tervezo.md, "Jogosítások a tervezőben"); a
  // position emptied by hand needs nobody.
  const found = dayStaffing(
    view.lanes.map((lane, index) => (lane.boxes.length > 0 ? laneNeeds[index] : null)),
    agents.map((agent) => context.recordsOf(agent.id)),
    day,
  );
  const candidates = new Map(
    view.lanes.map((lane, index) => {
      const options = agents.map((agent, a) => {
        const missing = found.lacks[index][a];
        return {
          id: agent.id,
          name: agent.name,
          fits: missing.length === 0,
          missing: missing.length > 0 ? describeShortfalls(missing, context.codeOf) : null,
        };
      });
      // Those who fit first (docs/spec/tervezo.md, "Jogosítások a tervezőben"), each group by name.
      const ordered = [...options.filter((o) => o.fits), ...options.filter((o) => !o.fits)];
      return [lane.positionId, ordered] as [string, typeof options];
    }),
  );
  const staffing: PlanStaffing = {
    unfilled: found.unfilled.map((index) => view.lanes[index].number),
    perQualification: found.perQualification.map((row) => ({ code: context.codeOf(row.qualificationId), need: row.need, have: row.have })),
    candidates,
  };
  return { ...view, dayId: stored.id, calculatedAt: stored.calculatedAt, settings, staffing };
}

/**
 * Moves a window to another position of its day, or to a new one, by hand
 * (docs/spec/tervezo.md, "Folyamat" 4). A position left empty goes. Returns the windows
 * of the target position, to warn about the rules it breaks.
 */
export async function movePlanItem(
  planId: string,
  day: string,
  itemId: string,
  target: string | "new",
): Promise<{ windows: PlanWindow[]; settings: PlanningSettings } | null> {
  return prisma.$transaction(async (tx) => {
    const planDay = await tx.planDay.findUnique({
      where: { planId_date: { planId, date: dateValue(day) } },
      select: { id: true, settings: true, positions: { select: { id: true, number: true } } },
    });
    const item = planDay && (await tx.planItem.findFirst({ where: { id: itemId, dayId: planDay.id } }));
    if (!planDay || !item) return null;

    let positionId = target;
    if (target === "new") {
      const number = Math.max(0, ...planDay.positions.map((p) => p.number)) + 1;
      positionId = (await tx.planPosition.create({ data: { dayId: planDay.id, number }, select: { id: true } })).id;
    } else if (!planDay.positions.some((p) => p.id === target)) {
      return null;
    }
    if (positionId !== item.positionId) {
      await tx.planItem.update({ where: { id: item.id }, data: { positionId, manual: true } });
      const left = await tx.planItem.count({ where: { positionId: item.positionId } });
      if (left === 0) await tx.planPosition.delete({ where: { id: item.positionId } });
    }
    const items = await tx.planItem.findMany({ where: { positionId }, include: { task: { select: { flightId: true } } } });
    return {
      windows: items.map((item) => itemWindow({ ...item, flightId: item.task.flightId })),
      settings: settingsFromJson(planDay.settings),
    };
  });
}

/** Names the positions of a plan day; an empty value clears the name. Unknown agents are refused. */
export async function setPositionNames(planId: string, day: string, names: ReadonlyMap<string, string | null>) {
  const planDay = await prisma.planDay.findUnique({
    where: { planId_date: { planId, date: dateValue(day) } },
    select: { positions: { select: { id: true } } },
  });
  if (!planDay) return false;
  const known = new Set(planDay.positions.map((p) => p.id));
  const userIds = [...new Set([...names.values()].filter((id): id is string => !!id))];
  const agents = await listRosterAgents(userIds);
  if (agents.length !== userIds.length || [...names.keys()].some((id) => !known.has(id))) return false;
  await prisma.$transaction(
    [...names].map(([id, userId]) => prisma.planPosition.update({ where: { id }, data: { userId } })),
  );
  return true;
}

export type DraftSaveResult =
  | { ok: true; saved: number; publishedDays: string[]; unnamed: number }
  | { ok: false; reason: "noSegmentType" }
  | { ok: false; reason: "conflicts"; conflicts: DraftConflict[] };

/**
 * "Mentés a tervezetbe" for the whole plan: every named position becomes a
 * draft shift of one segment. Published days are skipped; the other days'
 * earlier draft shifts from this plan are replaced. Nothing is written while
 * any new shift overlaps a draft shift of the same agent.
 */
export async function saveDraftShifts(planId: string, note: (day: string, number: number) => string): Promise<DraftSaveResult | null> {
  const plan = await getPlan(planId);
  if (!plan) return null;
  const [days, publications, { segmentTypeId }] = await Promise.all([
    prisma.planDay.findMany({
      where: { planId },
      select: {
        id: true,
        date: true,
        settings: true,
        positions: {
          select: {
            number: true,
            userId: true,
            user: { select: { name: true } },
            items: { select: { id: true, positionId: true, taskId: true, part: true, start: true, end: true, manual: true } },
          },
        },
      },
    }),
    listPublicationsInRange(plan.start, plan.end),
    getPlanningSettings(),
  ]);
  const type = segmentTypeId
    ? await prisma.segmentType.findFirst({ where: { id: segmentTypeId, active: true, operative: true }, select: { id: true } })
    : null;
  if (!type) return { ok: false, reason: "noSegmentType" };

  const positions = days.flatMap((d) =>
    d.positions.map((p) => ({
      dayId: d.id,
      day: dayText(d.date),
      number: p.number,
      userId: p.userId,
      userName: p.user?.name ?? null,
      windows: p.items.map(itemWindow),
      settings: settingsFromJson(d.settings),
    })),
  );
  const draft = draftPlan(positions, plan.days, publications);
  const replaced = days.filter((d) => draft.savedDays.includes(dayText(d.date))).map((d) => d.id);

  // The days planned here are the planner's from now on: they replace the shifts
  // of the roster maker, all but its TRN days (docs/tervek/beosztas-keszito.md,
  // "A beosztás elkészítése").
  const planned = [...new Set(draft.shifts.map((s) => s.day))];
  const replacedRoster: Prisma.ShiftWhereInput = {
    layer: "DRAFT",
    rosterDay: { date: { in: planned.map(dateValue) } },
    segments: { every: { segmentType: { operative: true } } },
  };

  // The agents' other draft shifts around the period; the ones this save replaces do not count.
  const around = { start: localDayRange(addDays(plan.start, -1)).start, end: localDayRange(addDays(plan.end, 2)).end };
  const others = await prisma.shift.findMany({
    where: {
      layer: "DRAFT",
      userId: { in: [...new Set(draft.shifts.map((s) => s.userId))] },
      OR: [{ planDayId: null }, { planDayId: { notIn: replaced } }],
      NOT: replacedRoster,
      segments: { some: { start: { lt: around.end }, end: { gt: around.start } } },
    },
    select: { userId: true, segments: { select: { start: true, end: true } } },
  });
  const spans = others.flatMap((shift) =>
    shift.segments.length
      ? [
          {
            userId: shift.userId,
            start: new Date(Math.min(...shift.segments.map((s) => s.start.getTime()))),
            end: new Date(Math.max(...shift.segments.map((s) => s.end.getTime()))),
          },
        ]
      : [],
  );
  const conflicts = draftConflicts(draft.shifts, spans);
  if (conflicts.length > 0) return { ok: false, reason: "conflicts", conflicts };

  await prisma.$transaction(async (tx) => {
    await tx.shift.deleteMany({ where: { layer: "DRAFT", planDayId: { in: replaced } } });
    await tx.shift.deleteMany({ where: replacedRoster });
    await markHandPlanned(tx, planned);
    for (const shift of draft.shifts) {
      await tx.shift.create({
        data: {
          userId: shift.userId,
          layer: "DRAFT",
          note: note(shift.day, shift.number),
          planDayId: shift.dayId,
          segments: { create: [{ start: shift.start, end: shift.end, segmentTypeId: type.id }] },
        },
      });
    }
  });
  return { ok: true, saved: draft.shifts.length, publishedDays: draft.publishedDays, unnamed: draft.unnamed.length };
}

/**
 * What "Kiosztás átvétele" needs of some days of a plan (one day, or all of
 * them): the items with the named agents and their day, and the tasks now.
 */
export async function loadTakeover(
  planId: string,
  days: readonly string[],
): Promise<{ items: TakeoverItem[]; tasks: Map<string, TakeoverTask> }> {
  const planDays = await prisma.planDay.findMany({
    where: { planId, date: { in: days.map(dateValue) } },
    select: { date: true, items: { select: { taskId: true, part: true, position: { select: { userId: true } } } } },
    orderBy: { date: "asc" },
  });
  const items = planDays.flatMap((planDay) =>
    planDay.items.map((item) => ({
      taskId: item.taskId,
      part: item.part,
      agentId: item.position.userId,
      day: dayText(planDay.date),
    })),
  );
  const tasks = new Map<string, TakeoverTask>();
  for (const taskId of new Set(items.map((item) => item.taskId))) {
    const view = await getTaskView(taskId);
    if (!view) continue;
    const kind = view.timeline.activeKind;
    tasks.set(taskId, {
      id: taskId,
      flightLabel: flightLabel(view.flight),
      type: view.timeline.shape.type,
      activeParts: (["ARRIVAL_PART", "DEPARTURE_PART"] as const).filter((part) => !!kind && hasPart(kind, part)),
      arrivalAgentId: view.arrivalAgent?.id ?? null,
      departureAgentId: view.departureAgent?.id ?? null,
    });
  }
  return { items, tasks };
}

export async function applyTakeover(updates: TakeoverResult["updates"]) {
  await prisma.$transaction(
    async (tx) => {
      const flights = new Set<string>();
      for (const { taskId, arrivalAgentId, departureAgentId } of updates) {
        // Taking over counts as assigning by hand: the parts it fills are locked.
        const before = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: { arrivalAgentId: true, departureAgentId: true, arrivalLocked: true, departureLocked: true } });
        const locks = locksAfter(before, { arrivalAgentId, departureAgentId }, false);
        const { flightId } = await tx.task.update({ where: { id: taskId }, data: { arrivalAgentId, departureAgentId, ...locks }, select: { flightId: true } });
        flights.add(flightId);
      }
      await applyTaskRules(tx, [...flights]);
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

/**
 * The qualifications each position of a plan day needs (docs/spec/tervezo.md,
 * "Jogosítások a tervezőben"): the union of its windows' requirements, with the
 * agent named for it.
 */
export async function positionRequirements(planId: string, day: string, context: QualificationContext) {
  const planDay = await prisma.planDay.findUnique({
    where: { planId_date: { planId, date: dateValue(day) } },
    select: {
      positions: {
        select: {
          id: true,
          number: true,
          userId: true,
          user: { select: { name: true } },
          items: { select: { part: true, task: { select: { ruleId: true, flight: { select: { airlineId: true, aircraftType: true } } } } } },
        },
        orderBy: { number: "asc" },
      },
    },
  });
  return (planDay?.positions ?? []).map((position) => ({
    id: position.id,
    number: position.number,
    userId: position.userId,
    userName: position.user?.name ?? null,
    required: [
      ...new Set(
        position.items.flatMap((item) =>
          windowRequirement(context.requirementsOf(item.task), item.part),
        ),
      ),
    ].sort(),
  }));
}

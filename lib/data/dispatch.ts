import type { DispatchReason, Prisma } from "@/generated/prisma/client";
import { taskBoxes, ojtBoxes, type BoardBox } from "@/lib/board";
import { listAdHocTasks } from "@/lib/data/adhoc";
import { toAdHocBoxes, toBoardTask } from "@/lib/data/board";
import { writeDispatchLog, type DispatchLogEntry } from "@/lib/data/dispatch-log";
import { getPlanningSettings } from "@/lib/data/planning";
import { listShiftsOverlapping } from "@/lib/data/shifts";
import { applyTaskRules, savingQualifications } from "@/lib/data/task-rules";
import { listTaskViewsForDay, type TaskView } from "@/lib/data/tasks";
import { dayText, dayValue, loadQualificationContext } from "@/lib/data/training";
import { listAgentOptions } from "@/lib/data/users";
import { prisma } from "@/lib/db";
import { dayCoverage, minutesOf, type DayCoverage, type Duty } from "@/lib/dispatch/coverage";
import { dispatchDayOf, dispatchRange } from "@/lib/dispatch/day";
import { closedReason, dispatch, type DispatchInput, type DispatchResult, type DispatchWindow, type OpenReason, type Practice } from "@/lib/dispatch/dispatch";
import { isDue, modeAt } from "@/lib/dispatch/due";
import { isLocked, lockUpdate } from "@/lib/dispatch/locks";
import { shortfalls, windowRequirement } from "@/lib/qualifications";
import { BUD_STATION_ID } from "@/lib/stations";
import { addDays, localDayRange, toLocalDate } from "@/lib/time";
import type { TimeWindow } from "@/lib/turnaround";

// The database side of the automatic dispatcher (docs/spec/kioszto.md): loads the day, lets the pure part decide
// (lib/dispatch), and writes what is still as it was loaded.

/** A round that has not ended for so long was cut off, e.g. by a restart. */
const LEASE_MS = 10 * 60_000;
/** New tasks of the rules are given out in the same round; this many times at most. */
const MAX_PASSES = 3;

const where = { stationId: BUD_STATION_ID };

interface LoadedDay {
  input: Omit<DispatchInput, "now" | "mode">;
  boxes: Map<string, BoardBox>;
}

const partRecorded = (view: TaskView, part: BoardBox["part"]) =>
  view.milestones.some((milestone) => (part === "WHOLE" || milestone.part === part) && view.records.has(milestone.id));

/** Everything that touches the shifts of the day, from its midnight to 03:00 of the next one. */
async function loadDay(day: string): Promise<LoadedDay> {
  const span = { start: localDayRange(day).start, end: dispatchRange(day).end };
  const days = [addDays(day, -1), day, addDays(day, 1)];
  const [lists, adHoc, shifts, { settings }, options, balanced] = await Promise.all([
    Promise.all(days.map((d) => listTaskViewsForDay(d))),
    listAdHocTasks({ start: localDayRange(days[0]).start, end: localDayRange(days[2]).end }),
    listShiftsOverlapping(span, "ACTUAL"),
    getPlanningSettings(),
    listAgentOptions(),
    prisma.dispatchLog.findMany({ where: { stationId: BUD_STATION_ID, day: dayValue(day), reason: "BALANCE" }, select: { taskId: true, placeId: true, part: true } }),
  ]);
  const views = [...new Map(lists.flat().map((view) => [view.id, view])).values()];
  const agents = options.map(({ id, name }) => ({ id, name }));
  const [context, saving, exams] = await Promise.all([
    loadQualificationContext(agents.map((agent) => agent.id)),
    savingQualifications([...new Map(views.map((view) => [view.flight.id, view.flight])).values()]),
    prisma.practicalExam.findMany({ where: { taskId: { in: views.map((view) => view.id) } }, select: { taskId: true, part: true } }),
  ]);
  const moved = new Set(balanced.map((entry) => `${entry.taskId ?? entry.placeId}:${entry.part}`));
  const boxes = new Map<string, BoardBox>();
  const practice: Practice[] = [];
  const windows: DispatchWindow[] = [];

  for (const view of views) {
    const task = toBoardTask(view);
    for (const box of ojtBoxes(task)) practice.push({ ...box, flightId: view.flight.id, agentId: box.agentId! });
    const tied = [...view.ojt, ...exams.filter((exam) => exam.taskId === view.id)].map((o) => o.part);
    const requirements = context.requirementsOf(view);
    for (const box of taskBoxes(task)) {
      boxes.set(box.id, box);
      windows.push({
        ...box,
        flightId: view.flight.id,
        adHoc: false,
        locked: isLocked(box.part, view.locks),
        started: view.status !== "PLANNED" || partRecorded(view, box.part),
        held: tied.some((part) => box.part === "WHOLE" || part === box.part),
        surplus: view.surplus,
        balanced: moved.has(box.id),
        requires: windowRequirement(requirements, box.part),
        prefers: view.isPrimary ? (saving.get(view.flight.id) ?? []) : [],
      });
    }
  }
  for (const task of adHoc) {
    const requires = task.requirements.filter((r) => r.qualification.active).map((r) => r.qualification.id);
    const places = new Map(task.places.map((place) => [place.id, place]));
    for (const box of toAdHocBoxes(task).flatMap(taskBoxes)) {
      const place = places.get(box.taskId)!;
      boxes.set(box.id, box);
      windows.push({
        ...box,
        flightId: task.id,
        adHoc: true,
        locked: place.locked,
        started: place.status !== "PLANNED" || place.records.length > 0,
        held: false,
        surplus: false,
        balanced: moved.has(box.id),
        requires,
        prefers: [],
      });
    }
  }

  const duties = shifts.flatMap((shift): Duty[] =>
    shift.start && shift.end
      ? [{ id: shift.id, agentId: shift.user.id, day: toLocalDate(shift.start), start: shift.start, end: shift.end, segments: shift.segments.map((s) => ({ ...s, operative: s.type.operative })) }]
      : [],
  );
  const known = new Map<string, boolean>();
  const qualified = (agentId: string, qualificationId: string, on: string) => {
    const key = `${agentId}|${qualificationId}|${on}`;
    const found = known.get(key) ?? shortfalls([qualificationId], context.recordsOf(agentId), on).length === 0;
    known.set(key, found);
    return found;
  };
  return { input: { windows, practice, duties, agents, qualified, settings }, boxes };
}

/** The coverage of the day's shifts (docs/spec/kioszto.md, "Lefedettség: az igazságos elosztás mércéje"). */
export async function getDayCoverage(day: string, now = new Date()): Promise<DayCoverage> {
  return coverageOf(day, await loadDay(day), now);
}

export interface OpenRow extends TimeWindow, OpenWindow {
  label: string;
}

/** For the page of the dispatcher: the coverage, and what the last run left with nobody and still has nobody. */
export async function getDispatchDay(day: string, now: Date): Promise<{ coverage: DayCoverage; open: OpenRow[]; names: Map<string, string> }> {
  const [loaded, { lastOpen }] = await Promise.all([loadDay(day), getDispatchState()]);
  const coverage = coverageOf(day, loaded, now);
  const people = await listAgentOptions(coverage.duties.map((duty) => duty.agentId));
  return {
    coverage,
    names: new Map(people.map((person) => [person.id, person.name])),
    open: lastOpen.flatMap((window) => {
      const box = loaded.boxes.get(window.windowId);
      return box && !box.agentId ? [{ ...window, start: box.start, end: box.end, label: labelOf(box) }] : [];
    }),
  };
}

/** What the dispatcher did on the day, the latest first. */
export async function listDispatchLog(day: string) {
  const person = { select: { name: true } } as const;
  return prisma.dispatchLog.findMany({
    where: { ...where, day: dayValue(day) },
    include: { fromAgent: person, toAgent: person },
    orderBy: [{ createdAt: "desc" }, { windowStart: "asc" }, { id: "asc" }],
    take: 500,
  });
}

export async function setTaskLock(taskId: string, part: BoardBox["part"], locked: boolean): Promise<void> {
  await prisma.task.update({ where: { id: taskId }, data: lockUpdate(part, locked) });
}

const labelOf = (box: BoardBox) => `${box.taskTypeCode} · ${box.flightLabel}`;

function coverageOf(day: string, { input: { windows, duties, settings } }: LoadedDay, now: Date): DayCoverage {
  const range = dispatchRange(day);
  const open = windows.filter((w) => !w.agentId && !w.surplus && w.start >= range.start && w.start < range.end && !closedReason(w, now));
  return dayCoverage(
    duties.filter((duty) => duty.day === day),
    windows.flatMap(({ agentId, start, end }) => (agentId ? [{ agentId, start, end }] : [])),
    open.reduce((sum, window) => sum + minutesOf(window), 0),
    settings,
  );
}

/** For the log. Evening out within the daily run is part of it: a part may still be moved once during the day. */
function reasonOf({ reason }: DispatchResult["changes"][number], boxes: LoadedDay["boxes"], mode: DispatchInput["mode"]): { reason: DispatchReason; detail?: Prisma.InputJsonValue } {
  if (reason.kind === "CONFLICT") return { reason: "CONFLICT", detail: { conflicts: reason.conflicts } };
  if (reason.kind === "SWAP") return { reason: "SWAP", detail: { for: labelOf(boxes.get(reason.windowId)!) } };
  if (mode === "DAILY" && reason.kind !== "SURPLUS") return { reason: "DAILY" };
  return reason.kind === "BALANCE" ? { reason: "BALANCE", detail: { before: reason.before, after: reason.after } } : { reason: reason.kind };
}

/** Writes the changes; one that somebody else was quicker with is left out. Returns how many were written. */
async function writeChanges(result: DispatchResult, { boxes, input }: LoadedDay, mode: DispatchInput["mode"], now: Date): Promise<number> {
  const windows = new Map(input.windows.map((window) => [window.id, window]));
  return prisma.$transaction(
    async (tx) => {
      const log: DispatchLogEntry[] = [];
      const flights = new Set<string>();
      const entryOf = (change: DispatchResult["changes"][number], box: BoardBox) => ({
        part: box.part,
        label: labelOf(box),
        windowStart: box.start,
        fromAgentId: change.from,
        toAgentId: change.to,
        ...reasonOf(change, boxes, mode),
      });

      const places = result.changes.filter((change) => windows.get(change.windowId)!.adHoc);
      const open = { locked: false, status: "PLANNED" } as const;
      // Everybody leaves their place first: two places of a task are never the same person's.
      const free = new Set<string>();
      for (const change of places) {
        const { taskId: id, flightId } = windows.get(change.windowId)!;
        const { count } = await tx.adHocPlace.updateMany({ where: { id, ...open, agentId: change.from, task: { id: flightId, deletedAt: null } }, data: { agentId: null } });
        if (count > 0) free.add(change.windowId);
      }
      for (const change of places) {
        if (!free.has(change.windowId)) continue;
        const { taskId: placeId, flightId: taskId } = windows.get(change.windowId)!;
        if (change.to && (await tx.adHocPlace.count({ where: { taskId, agentId: change.to } })) > 0) {
          // Given to the same task by hand in the meantime: the next round decides anew.
          await tx.adHocPlace.update({ where: { id: placeId }, data: { agentId: change.from } });
          continue;
        }
        const place = await tx.adHocPlace.update({ where: { id: placeId }, data: { agentId: change.to } });
        await tx.adHocEvent.create({ data: { taskId, kind: "ASSIGNED", placeNumber: place.number, fromAgentId: change.from, toAgentId: change.to, createdAt: now } });
        log.push({ ...entryOf(change, boxes.get(change.windowId)!), placeId });
      }

      for (const change of result.changes) {
        const { taskId, flightId, part, adHoc } = windows.get(change.windowId)!;
        if (adHoc) continue;
        const arrival = part !== "DEPARTURE_PART";
        const { count } = await tx.task.updateMany({
          where: {
            id: taskId,
            status: "PLANNED",
            ...(arrival ? { arrivalAgentId: change.from, arrivalLocked: false } : {}),
            // On a quick turnaround the arrival agent does both parts, whatever is stored.
            ...(part === "WHOLE" ? { departureLocked: false } : {}),
            ...(arrival ? {} : { departureAgentId: change.from, departureLocked: false }),
          },
          data: { ...(arrival ? { arrivalAgentId: change.to } : {}), ...(part === "ARRIVAL_PART" ? {} : { departureAgentId: change.to }) },
        });
        if (count === 0) continue;
        flights.add(flightId);
        log.push({ ...entryOf(change, boxes.get(change.windowId)!), taskId });
      }
      await applyTaskRules(tx, [...flights].sort());
      await writeDispatchLog(tx, log, now);
      return log.length;
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

/** A window left with nobody, as the last round saw it. */
export interface OpenWindow {
  windowId: string;
  reason: OpenReason;
}

export async function getDispatchState() {
  const [row, refresh] = await Promise.all([prisma.dispatchSetting.findUnique({ where }), prisma.ikarusRefresh.findUnique({ where, select: { lastSuccessAt: true } })]);
  return {
    enabled: row?.enabled ?? false,
    /** Its marks show once it has been used. */
    inUse: !!row && (row.enabled || row.lastRunAt !== null),
    lastRunAt: row?.lastRunAt ?? null,
    lastDay: row?.lastDay ? dayText(row.lastDay) : null,
    lastChanges: row?.lastChanges ?? 0,
    lastOpen: (row?.lastOpen ?? []) as unknown as OpenWindow[],
    lastErrorAt: row?.lastErrorAt ?? null,
    refreshedAt: refresh?.lastSuccessAt ?? null,
  };
}

export async function switchDispatcher(enabled: boolean): Promise<void> {
  const data = { enabled, lastErrorAt: null };
  await prisma.dispatchSetting.upsert({ where, create: { ...where, ...data }, update: data });
}

/** One run: the daily one when the day has had none, else a round. Null when another one is running. */
export async function runDispatcher(now = new Date()): Promise<{ changes: number; open: number } | null> {
  await prisma.dispatchSetting.upsert({ where, create: where, update: {} });
  const lease = await prisma.dispatchSetting.updateMany({
    where: { ...where, OR: [{ runningSince: null }, { runningSince: { lt: new Date(Date.now() - LEASE_MS) } }] },
    data: { runningSince: new Date() },
  });
  if (lease.count === 0) return null;
  try {
    const { lastDay } = await getDispatchState();
    const day = dispatchDayOf(now);
    const mode = modeAt(lastDay, now);
    let changes = 0;
    let result: DispatchResult;
    for (let pass = 1; ; pass++) {
      const loaded = await loadDay(day);
      // The passes after the first are for the tasks it made the rules add.
      result = dispatch({ ...loaded.input, now, mode });
      const written = result.changes.length > 0 ? await writeChanges(result, loaded, mode, now) : 0;
      changes += written;
      if (written === 0 || pass === MAX_PASSES) break;
    }
    const open = result.open satisfies OpenWindow[];
    await prisma.dispatchSetting.update({
      where,
      data: { runningSince: null, lastRunAt: now, lastDay: dayValue(day), lastChanges: changes, lastOpen: open as unknown as Prisma.InputJsonValue, lastErrorAt: null },
    });
    return { changes, open: open.length };
  } catch (error) {
    await prisma.dispatchSetting.update({ where, data: { runningSince: null, lastErrorAt: new Date() } }).catch(() => undefined);
    throw error;
  }
}

/** For the background job: a run when it is time for one. */
export async function runDueDispatch(now: Date): Promise<{ changes: number; open: number } | null> {
  return isDue(await getDispatchState(), now) ? runDispatcher(now) : null;
}

/** After an ad hoc task was made or changed: a round at once, without waiting for the next one. */
export async function dispatchNow(): Promise<void> {
  try {
    if ((await getDispatchState()).enabled) await runDispatcher();
  } catch {
    // The page shows the error, and the next round tries again.
  }
}

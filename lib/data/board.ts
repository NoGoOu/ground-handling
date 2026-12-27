import { buildBoard, type Board, type BoardBox, type BoardTask } from "@/lib/board";
import { placeLabel } from "@/lib/adhoc";
import { listAdHocTasks, type AdHocTaskView } from "@/lib/data/adhoc";
import { listShiftsForDay } from "@/lib/data/shifts";
import { listTaskViewsForDay, type TaskView } from "@/lib/data/tasks";
import { describeShortfalls, loadQualificationContext } from "@/lib/data/training";
import { listAgentOptions } from "@/lib/data/users";
import { flightLabel } from "@/lib/flight";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { shortfalls, windowRequirement } from "@/lib/qualifications";
import { formatDayShort, formatTime, localDayRange, toLocalDate } from "@/lib/time";

export function toBoardTask(task: TaskView): BoardTask {
  return {
    id: task.id,
    flightId: task.flight.id,
    taskTypeCode: task.taskType.label,
    flightLabel: flightLabel(task.flight),
    stand: task.flight.stand ?? messages.flightForm.none,
    status: task.status,
    late: task.late.scheduled
      ? fmt(messages.late.scheduled, {
          time: `${formatDayShort(toLocalDate(task.late.scheduled))} ${formatTime(task.late.scheduled)}`,
        })
      : null,
    type: task.timeline.shape.type,
    arrivalAgentId: task.arrivalAgent?.id ?? null,
    departureAgentId: task.effectiveDepartureAgent?.id ?? null,
    surplus: task.surplus,
    locks: task.locks,
    windows: task.timeline.shape.windows,
    trainees: {
      arrival: task.ojt.find((session) => session.part === "ARRIVAL_PART")?.trainee.id ?? null,
      departure: task.ojt.find((session) => session.part === "DEPARTURE_PART")?.trainee.id ?? null,
    },
  };
}

/** One box for each person of an ad hoc task (docs/tervek/adhoc-feladatok.md, "Hol látszik"). */
export const toAdHocBoxes = (task: AdHocTaskView): BoardTask[] =>
  task.places.map((place) => ({
    id: place.id,
    adHocId: task.id,
    taskTypeCode: task.taskType.code,
    flightLabel: placeLabel(task.name, place.number, task.places.length),
    stand: task.location ?? messages.flightForm.none,
    status: place.status,
    late: null,
    type: null,
    arrivalAgentId: place.agentId,
    departureAgentId: null,
    windows: [task.window],
    locks: { arrivalLocked: place.locked, departureLocked: false },
  }));

/** The band view of one Budapest day: lanes, boxes and conflicts. */
export async function getBoardForDay(localDate: string): Promise<Board> {
  const [tasks, adHoc, shifts] = await Promise.all([
    listTaskViewsForDay(localDate),
    listAdHocTasks(localDayRange(localDate)),
    listShiftsForDay(localDate, "ACTUAL"),
  ]);
  const agents = await listAgentOptions([
    ...tasks.flatMap((task) => [task.arrivalAgent?.id ?? null, task.departureAgent?.id ?? null]),
    ...tasks.flatMap((task) => task.ojt.map((session) => session.trainee.id)),
    ...adHoc.flatMap((task) => task.places.map((place) => place.agentId)),
    ...shifts.map((shift) => shift.user.id),
  ]);

  // The qualifications each box needs, against its lane's agent
  // (docs/spec/kepzes.md, "Követelmények").
  const context = await loadQualificationContext(agents.map((agent) => agent.id));
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const adHocRequires = new Map(adHoc.map((task) => [task.id, task.requirements.filter((r) => r.qualification.active).map((r) => r.qualification.id)]));
  const qualificationGaps = (box: BoardBox, agentId: string) => {
    const task = byId.get(box.taskId);
    const required = box.adHocId ? adHocRequires.get(box.adHocId) : task && windowRequirement(context.requirementsOf(task), box.part);
    if (!required) return null;
    const missing = shortfalls(required, context.recordsOf(agentId), toLocalDate(box.start));
    return missing.length > 0 ? describeShortfalls(missing, context.codeOf) : null;
  };

  // Lanes come from the actual roster: operative segments are working time,
  // non-operative ones may cast a block.
  return buildBoard({
    qualificationGaps,
    tasks: [...tasks.map(toBoardTask), ...adHoc.flatMap(toAdHocBoxes)],
    segments: shifts.flatMap((shift) =>
      shift.segments.map((segment) => ({
        id: segment.id,
        userId: shift.user.id,
        start: segment.start,
        end: segment.end,
        typeName: segment.type.name,
        operative: segment.type.operative,
        createBlock: segment.createBlock,
        travelBeforeMinutes: segment.travelBeforeMinutes,
        travelAfterMinutes: segment.travelAfterMinutes,
        location: segment.location,
        description: segment.description,
      })),
    ),
    agents,
  });
}

/** The conflicts of a box as one line; a missing qualification is named (docs/spec/kepzes.md, "Figyelmeztetések"). */
export function describeBoxConflicts(box: Pick<BoardBox, "conflicts" | "qualificationGaps">): string {
  return box.conflicts
    .map((kind) =>
      kind === "QUALIFICATION" && box.qualificationGaps
        ? fmt(messages.board.qualificationConflict, { list: box.qualificationGaps })
        : messages.board.conflicts[kind],
    )
    .join(", ");
}

/** The conflicts of one box as they are now, as a warning message (docs/spec/beosztas.md, "Kiosztás és ütközés"). */
export async function boxWarning(localDate: string, boxId: string): Promise<string | undefined> {
  const board = await getBoardForDay(localDate);
  const box = board.lanes.flatMap((lane) => lane.boxes).find((candidate) => candidate.id === boxId);
  if (!box || box.conflicts.length === 0) return undefined;
  return fmt(messages.board.conflictWarning, { reasons: describeBoxConflicts(box) });
}

import type { TaskStatus } from "@/generated/prisma/enums";
import { isLocked, type PartLocks } from "@/lib/dispatch/locks";
import { windowsOverlap, type OccupancyWindow, type Part, type TimeWindow, type TurnaroundType } from "@/lib/turnaround";

// Model of the band view (docs/spec/beosztas.md, "Sávos idősoros nézet"). Pure functions:
// the data layer passes in tasks and shifts, and gets lanes and boxes back.

/**
 * The conflicts of the band view (docs/spec/beosztas.md, "Kiosztás és ütközés"): two
 * occupancy windows of the same agent overlap, an occupancy window runs into a
 * non-operative block, or it is not inside the agent's operative segments.
 * Since the task types (docs/spec/jaratok.md, "Feladattípusok") also: the agent
 * works another task type of the same flight, which different people should do;
 * and since the qualifications (docs/spec/kepzes.md, "Követelmények"): the
 * agent lacks one the window needs.
 */
export type ConflictKind = "OVERLAP" | "BLOCK" | "OUTSIDE_SHIFT" | "SAME_FLIGHT" | "QUALIFICATION";

/** What the view needs from a task; the data layer maps a TaskView onto this. */
export interface BoardTask {
  id: string;
  /**
   * The ad hoc task whose place this is (docs/tervek/adhoc-feladatok.md); its
   * name and location stand for the flight and the stand.
   */
  adHocId?: string;
  /** The flight, to tell two task types of it given to one agent (docs/spec/jaratok.md, "Feladattípusok"). */
  flightId?: string;
  /** Shown on the box (docs/spec/jaratok.md, "Feladattípusok"). */
  taskTypeCode?: string;
  flightLabel: string;
  stand: string;
  status: TaskStatus;
  /** "Késik" with the original scheduled time, already formatted; null when on time. */
  late: string | null;
  /** The rules do not ask for it any more (docs/spec/feladat-szabalyok.md, "Kiértékelés"). */
  surplus?: boolean;
  /** Null on a one-sided flight: its single box is the part it has. */
  type: TurnaroundType | null;
  arrivalAgentId: string | null;
  /** As assigned; on a quick turnaround the arrival agent covers both parts. */
  departureAgentId: string | null;
  windows: OccupancyWindow[];
  /** What the automatic dispatcher leaves alone (docs/tervek/pi-teszt.md, "Mihez nyúlhat"). */
  locks?: PartLocks;
  /**
   * The trainees next to the agents, as stored (docs/spec/kepzes.md, "On the
   * job gyakorlás (OJT)"); on a quick turnaround the arrival one does both.
   */
  trainees?: { arrival: string | null; departure: string | null };
}

/** One segment of the actual roster, operative or not. */
export interface BoardSegment extends TimeWindow {
  id: string;
  userId: string;
  typeName: string;
  operative: boolean;
  createBlock: boolean;
  travelBeforeMinutes: number;
  travelAfterMinutes: number;
  location: string | null;
  description: string | null;
}

/** A non-operative segment shown on the lane, travel time included. */
export interface BoardBlock extends TimeWindow {
  id: string;
  label: string;
  location: string | null;
  description: string | null;
  /** The segment itself, without the travel time. */
  segment: TimeWindow;
}

const MINUTE_MS = 60_000;

/** What decides whether a segment casts a block, and how long it is. */
export type BlockSource = Pick<BoardSegment, "start" | "end" | "operative" | "createBlock" | "travelBeforeMinutes" | "travelAfterMinutes">;

/** Only a non-operative segment marked for it casts a block (docs/spec/beosztas.md, "Nem operatív részek blokkja"). */
export function castsBlock(segment: Pick<BlockSource, "operative" | "createBlock">): boolean {
  return !segment.operative && segment.createBlock;
}

/** Block: segment start − travel there → segment end + travel back. */
export function blockWindow(segment: Pick<BlockSource, "start" | "end" | "travelBeforeMinutes" | "travelAfterMinutes">): TimeWindow {
  return {
    start: new Date(segment.start.getTime() - segment.travelBeforeMinutes * MINUTE_MS),
    end: new Date(segment.end.getTime() + segment.travelAfterMinutes * MINUTE_MS),
  };
}

export function blockOf(segment: BoardSegment): BoardBlock {
  return {
    id: segment.id,
    label: segment.typeName,
    location: segment.location,
    description: segment.description,
    ...blockWindow(segment),
    segment: { start: segment.start, end: segment.end },
  };
}

/** The blocks of one agent's day, in time order. */
export function blocksOf(segments: readonly BoardSegment[]): BoardBlock[] {
  return segments
    .filter(castsBlock)
    .map(blockOf)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

export interface BoardBox extends TimeWindow {
  /** Stable id for drag and drop: task and part. */
  id: string;
  taskId: string;
  part: Part | "WHOLE";
  adHocId?: string;
  flightId?: string;
  taskTypeCode?: string;
  flightLabel: string;
  stand: string;
  status: TaskStatus;
  late: string | null;
  surplus?: boolean;
  locked?: boolean;
  agentId: string | null;
  conflicts: ConflictKind[];
  /** The missing or expired qualifications, named, with a QUALIFICATION conflict. */
  qualificationGaps?: string;
  /**
   * A trainee's box on their own lane (docs/spec/kepzes.md, "On the job
   * gyakorlás (OJT)"): not dragged, but checked for conflicts.
   */
  ojt?: boolean;
}

export interface BoardLane {
  agent: { id: string; name: string };
  /** Operative stretches: the time the agent may work flights. */
  shifts: TimeWindow[];
  blocks: BoardBlock[];
  /** False when the agent has tasks that day but no shift (marked in the view). */
  hasShift: boolean;
  boxes: BoardBox[];
}

export interface Board {
  lanes: BoardLane[];
  unassigned: BoardBox[];
}

/** One box on a quick turnaround, two on a long one. */
export function taskBoxes(task: BoardTask): BoardBox[] {
  return task.windows.map((window) => ({
    id: `${task.id}:${window.part}`,
    taskId: task.id,
    part: window.part,
    flightId: task.flightId,
    taskTypeCode: task.taskTypeCode,
    ...(task.surplus ? { surplus: true } : {}),
    ...(task.adHocId ? { adHocId: task.adHocId } : {}),
    ...(task.locks && isLocked(window.part, task.locks) ? { locked: true } : {}),
    start: window.start,
    end: window.end,
    flightLabel: task.flightLabel,
    stand: task.stand,
    status: task.status,
    late: task.late,
    agentId: window.part === "DEPARTURE_PART" ? task.departureAgentId : task.arrivalAgentId,
    conflicts: [],
  }));
}

/**
 * The trainees' boxes (docs/spec/kepzes.md, "On the job gyakorlás (OJT)"): the
 * same windows as the agents', on the trainee's lane, marked OJT. A quick
 * turnaround's one box is the arrival trainee's.
 */
export function ojtBoxes(task: BoardTask): BoardBox[] {
  if (!task.trainees) return [];
  const { arrival, departure } = task.trainees;
  return taskBoxes(task).flatMap((box) => {
    const trainee = box.part === "DEPARTURE_PART" ? departure : arrival;
    return trainee ? [{ ...box, id: `${box.id}:ojt`, agentId: trainee, ojt: true }] : [];
  });
}

/** Merges touching or overlapping windows into continuous stretches. */
export function mergeWindows(windows: readonly TimeWindow[]): TimeWindow[] {
  const sorted = [...windows].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: TimeWindow[] = [];
  for (const window of sorted) {
    const last = merged.at(-1);
    if (last && window.start.getTime() <= last.end.getTime()) {
      if (window.end.getTime() > last.end.getTime()) last.end = window.end;
    } else {
      merged.push({ start: window.start, end: window.end });
    }
  }
  return merged;
}

function isCovered(box: TimeWindow, stretches: readonly TimeWindow[]): boolean {
  return stretches.some(
    (s) => s.start.getTime() <= box.start.getTime() && box.end.getTime() <= s.end.getTime(),
  );
}

/** What a conflict is told from. */
export type ConflictWindow = TimeWindow & Pick<BoardBox, "id" | "taskId" | "flightId">;

/** The conflicts of one window with the agent's other ones, operative stretches (merged) and blocks. */
export function conflictsOf(
  box: ConflictWindow,
  others: readonly ConflictWindow[],
  stretches: readonly TimeWindow[],
  blocks: readonly TimeWindow[],
): ConflictKind[] {
  const kinds = new Set<ConflictKind>();
  if (!isCovered(box, stretches)) kinds.add("OUTSIDE_SHIFT");
  for (const other of others) {
    if (other.id !== box.id && windowsOverlap(box, other)) kinds.add("OVERLAP");
    // Two task types of one flight: different people should do them
    // (docs/spec/jaratok.md, "Feladattípusok").
    if (box.flightId && other.flightId === box.flightId && other.taskId !== box.taskId) kinds.add("SAME_FLIGHT");
  }
  if (blocks.some((block) => windowsOverlap(box, block))) kinds.add("BLOCK");
  return [...kinds];
}

/**
 * Conflicts of one agent: two occupancy windows overlapping, a window running
 * into a block, and a window outside the operative segments.
 */
export function conflictsFor(
  boxes: readonly BoardBox[],
  shifts: readonly TimeWindow[],
  blocks: readonly TimeWindow[] = [],
): Map<string, ConflictKind[]> {
  const stretches = mergeWindows(shifts);
  const result = new Map<string, ConflictKind[]>();
  for (const box of boxes) {
    const kinds = conflictsOf(box, boxes, stretches, blocks);
    if (kinds.length > 0) result.set(box.id, kinds);
  }
  return result;
}

export interface Assignment {
  arrivalAgentId: string | null;
  departureAgentId: string | null;
}

/**
 * Dropping a box on a lane: the arrival box sets the arrival agent, the
 * departure box the departure agent. A quick turnaround has one box and both
 * parts go to the arrival agent (time rule 8). A null agent clears the assignment.
 */
export function assignmentUpdate(
  part: Part | "WHOLE",
  type: TurnaroundType | null,
  agentId: string | null,
  current: Assignment,
): Assignment {
  if (part === "DEPARTURE_PART") return { ...current, departureAgentId: agentId };
  if (type === "QUICK") return { arrivalAgentId: agentId, departureAgentId: agentId };
  return { ...current, arrivalAgentId: agentId };
}

const HOUR_MS = 3_600_000;

/**
 * Time range of the view: the day, widened to whole hours so that boxes and
 * shifts reaching outside the day (night shifts, long turnarounds) still fit.
 */
export function boardRange(day: TimeWindow, windows: readonly TimeWindow[]): TimeWindow {
  const startMs = Math.min(day.start.getTime(), ...windows.map((w) => w.start.getTime()));
  const endMs = Math.max(day.end.getTime(), ...windows.map((w) => w.end.getTime()));
  return {
    start: new Date(Math.floor(startMs / HOUR_MS) * HOUR_MS),
    end: new Date(Math.ceil(endMs / HOUR_MS) * HOUR_MS),
  };
}

/** Whole hours of the range, for the axis labels. */
export function hourTicks(range: TimeWindow): Date[] {
  const ticks: Date[] = [];
  for (let ms = range.start.getTime(); ms <= range.end.getTime(); ms += HOUR_MS) ticks.push(new Date(ms));
  return ticks;
}

/** Lanes for agents with a shift that day, plus agents that only have tasks. */
export function buildBoard({
  tasks,
  segments,
  agents,
  qualificationGaps,
}: {
  tasks: readonly BoardTask[];
  segments: readonly BoardSegment[];
  agents: readonly { id: string; name: string }[];
  /** What the agent lacks for the box, named; null when nothing (docs/spec/kepzes.md, "Figyelmeztetések"). */
  qualificationGaps?: (box: BoardBox, agentId: string) => string | null;
}): Board {
  const boxes = tasks.flatMap(taskBoxes);
  const practice = tasks.flatMap(ojtBoxes);
  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  const laneIds = new Set<string>();
  for (const segment of segments) laneIds.add(segment.userId);
  for (const box of [...boxes, ...practice]) if (box.agentId) laneIds.add(box.agentId);

  const lanes = [...laneIds]
    .map((id) => {
      const agentSegments = segments.filter((segment) => segment.userId === id);
      const agentShifts = agentSegments
        .filter((segment) => segment.operative)
        .map(({ start, end }) => ({ start, end }));
      const agentBlocks = blocksOf(agentSegments);
      // A trainee's practice takes their time like a task of their own
      // (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
      const laneBoxes = [...boxes, ...practice].filter((box) => box.agentId === id);
      const conflicts = conflictsFor(laneBoxes, agentShifts, agentBlocks);
      return {
        agent: byId.get(id) ?? { id, name: id },
        shifts: agentShifts,
        blocks: agentBlocks,
        hasShift: agentShifts.length > 0,
        boxes: laneBoxes
          .map((box) => {
            // A trainee is still training: their qualifications are not asked for.
            const gaps = box.ojt ? null : (qualificationGaps?.(box, id) ?? null);
            const kinds = conflicts.get(box.id) ?? [];
            return gaps
              ? { ...box, conflicts: [...kinds, "QUALIFICATION" as const], qualificationGaps: gaps }
              : { ...box, conflicts: kinds };
          })
          .sort((a, b) => a.start.getTime() - b.start.getTime()),
      };
    })
    .sort((a, b) => a.agent.name.localeCompare(b.agent.name, "hu"));

  return {
    lanes,
    unassigned: boxes.filter((box) => !box.agentId).sort((a, b) => a.start.getTime() - b.start.getTime()),
  };
}

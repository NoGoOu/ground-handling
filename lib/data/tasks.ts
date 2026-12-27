import type { Prisma } from "@/generated/prisma/client";
import type { EstimateSource, HandledParts, TaskStatus } from "@/generated/prisma/enums";
import type { Db } from "@/lib/data/rule-book";
import { prisma } from "@/lib/db";
import { readMetrics, type OjtMetrics } from "@/lib/exams/ojt";
import { lateness, type Lateness } from "@/lib/flight";
import { candidateWindow, dayAnchors, tasksForDay } from "@/lib/flight-day";
import { parseTemplateSnapshot } from "@/lib/snapshot";
import { getSettings } from "@/lib/settings";
import { commonParts, partsOf } from "@/lib/task-rules/evaluate";
import { localDayRange } from "@/lib/time";
import type { TaskTimelineData } from "@/lib/timeline/display";
import { planSegments, toSegmentDef, type SegmentDef } from "@/lib/timeline/segments";
import {
  ATA_CODE,
  ATD_CODE,
  BOTH_PARTS,
  computeTimeline,
  effectiveDepartureAgentId,
  type DeviationThresholds,
  type MilestoneDef,
  type Part,
  type TemplateParams,
  type TemplateParts,
  type Timeline,
} from "@/lib/turnaround";

const personSelect = { select: { id: true, name: true } } as const;

/**
 * The primary task's ATA/ATD records: the flight's actuals when the system has
 * none (docs/spec/jaratok.md, "Feladattípusok").
 */
const primaryActualsInclude = {
  where: { isPrimary: true },
  select: {
    records: {
      where: { milestoneDefinition: { code: { in: [ATA_CODE, ATD_CODE] } } },
      select: { actualTime: true, milestoneDefinition: { select: { code: true } } },
    },
  },
} satisfies Prisma.Flight$tasksArgs;

/** A task no longer needed is not shown and not counted anywhere (docs/tervek/feladat-szabalyok.md, "Kiértékelés"). */
export const SHOWN = { need: { not: "NOT_NEEDED" } } satisfies Prisma.TaskWhereInput;

const taskInclude = {
  rule: { select: { count: true } },
  template: { include: { milestones: true } },
  taskType: { select: { id: true, name: true, code: true } },
  flight: {
    include: {
      airline: true,
      tasks: primaryActualsInclude,
      etaRecordedBy: personSelect,
      etdRecordedBy: personSelect,
      arrivalCancelledBy: personSelect,
      departureCancelledBy: personSelect,
    },
  },
  arrivalAgent: personSelect,
  departureAgent: personSelect,
  records: { include: { recordedBy: personSelect, updatedBy: personSelect } },
  // Trainees next to the agents (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
  ojtSessions: {
    include: {
      trainee: personSelect,
      mentor: personSelect,
      addedBy: personSelect,
      process: {
        select: {
          id: true,
          status: true,
          training: {
            select: {
              id: true,
              name: true,
              ojtRequiredCount: true,
              ojtMinCompletenessPercent: true,
              ojtMinOnTimePercent: true,
              qualification: { select: { id: true, active: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.TaskInclude;

type TaskWithRelations = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

export interface PersonRef {
  id: string;
  name: string;
}

export interface RecordInfo {
  actualTime: Date;
  recordedBy: PersonRef;
  recordedAt: Date;
  updatedBy: PersonRef | null;
  updatedAt: Date | null;
  /** Recorded, or last corrected, by the trainee of the part (docs/spec/kepzes.md, "On the job gyakorlás (OJT)"). */
  byTrainee: boolean;
  updatedByTrainee: boolean;
}

/**
 * A trainee next to the agent of a part, with the mentor's evaluation
 * (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
 */
export interface OjtSessionView {
  id: string;
  part: Part;
  trainee: PersonRef;
  process: {
    id: string;
    status: "IN_PROGRESS" | "RELEASED" | "ABORTED";
    training: {
      id: string;
      name: string;
      ojtRequiredCount: number;
      ojtMinCompletenessPercent: number;
      ojtMinOnTimePercent: number;
      qualification: { id: string; active: boolean } | null;
    };
  };
  addedBy: PersonRef;
  addedAt: Date;
  verdict: "PASS" | "FAIL" | null;
  comment: string | null;
  /** Frozen at the evaluation. */
  metrics: OjtMetrics | null;
  mentor: PersonRef | null;
  evaluatedAt: Date | null;
}

/** Where the current ETA or ETD came from ("Késés és törlés"). */
export interface EstimateInfo {
  source: EstimateSource | null;
  note: string | null;
  by: PersonRef | null;
  at: Date | null;
}

export interface Cancellation {
  by: PersonRef | null;
  at: Date | null;
}

export interface TaskView {
  id: string;
  status: TaskStatus;
  /** The kind of work (docs/spec/jaratok.md, "Feladattípusok"). */
  taskType: { id: string; name: string; code: string; label: string };
  /** Gives the qualifications the task needs (docs/spec/kepzes.md, "Követelmények"). */
  ruleId: string | null;
  /** Not needed any more, but somebody works on it: the shift lead decides. */
  surplus: boolean;
  /** Its ATA/ATD records are the flight's when the external system has none. */
  isPrimary: boolean;
  /** The parts of the task's template. */
  templateParts: TemplateParts;
  flight: {
    id: string;
    airlineId: string;
    aircraftType: string | null;
    /** Which parts we handle; null: the airline's default. */
    handledParts: HandledParts | null;
    airlineHandledParts: HandledParts;
    /** No rule gave a primary task (docs/tervek/feladat-szabalyok.md, "Kiértékelés"). */
    primaryFallback: boolean;
    /** The arrival part; null on a departure-only flight (time rule 11). */
    inboundFlightNumber: string | null;
    /** The departure part; null on an arrival-only flight (time rule 11). */
    outboundFlightNumber: string | null;
    /** Null until the shift lead sets it. */
    stand: string | null;
    sta: Date | null;
    eta: Date | null;
    std: Date | null;
    etd: Date | null;
    ata: Date | null;
    atd: Date | null;
    airline: { name: string; iataCode: string };
    templateName: string;
    etaInfo: EstimateInfo | null;
    etdInfo: EstimateInfo | null;
    /** Null while the part is worked. */
    arrivalCancellation: Cancellation | null;
    departureCancellation: Cancellation | null;
    arrivalCancelled: boolean;
    departureCancelled: boolean;
    /** "Az utolsó importból hiányzik", per part. */
    arrivalMissing: boolean;
    departureMissing: boolean;
  };
  /** "Késik": the effective arrival or departure is later than scheduled. */
  late: Lateness;
  arrivalAgent: PersonRef | null;
  /** As assigned; on a quick turnaround the arrival agent does this part instead. */
  departureAgent: PersonRef | null;
  effectiveDepartureAgent: PersonRef | null;
  params: TemplateParams;
  milestones: MilestoneDef[];
  /** True when a completed task is calculated from its template snapshot. */
  frozen: boolean;
  /** The segments of that snapshot; an older one has none. */
  frozenSegments: SegmentDef[];
  /** Agent records keyed by milestone definition id. */
  records: Map<string, RecordInfo>;
  timeline: Timeline;
  /** At most one per part, as stored; on a quick turnaround the arrival one covers both. */
  ojt: OjtSessionView[];
}

/** "RAMP 1", "RAMP 2" when the flight needs several of the type (docs/tervek/feladat-szabalyok.md, "Kiértékelés"), else the code. */
export function taskLabel(task: { number: number; taskType: { code: string }; rule: { count: number } | null }): string {
  return task.number > 1 || (task.rule?.count ?? 1) > 1 ? `${task.taskType.code} ${task.number}` : task.taskType.code;
}

function templateFor(task: TaskWithRelations): {
  params: TemplateParams;
  milestones: MilestoneDef[];
  parts: TemplateParts;
  frozen: boolean;
  frozenSegments: SegmentDef[];
} {
  const snapshot = task.status === "COMPLETED" ? parseTemplateSnapshot(task.templateSnapshot) : null;
  if (snapshot) return { params: snapshot.params, milestones: snapshot.milestones, parts: snapshot.parts ?? BOTH_PARTS, frozen: true, frozenSegments: snapshot.segments ?? [] };
  const { template, flight } = task;
  const own = { arrival: template.arrivalPart, departure: template.departurePart };
  // Only the parts we handle; a task left without any (a surplus one) keeps its own.
  const handled = commonParts(own, partsOf(flight.handledParts ?? flight.airline.handledParts));
  return {
    params: template,
    milestones: template.milestones,
    parts: handled.arrival || handled.departure ? handled : own,
    frozen: false,
    frozenSegments: [],
  };
}

/** For a task that is not primary, the primary task's ATA/ATD records (docs/spec/jaratok.md, "Feladattípusok"). */
function primaryRecordsFor(task: TaskWithRelations): { ata: Date | null; atd: Date | null } | undefined {
  const primary = task.flight.tasks[0];
  if (task.isPrimary || !primary) return undefined;
  const byCode = (code: string) => primary.records.find((r) => r.milestoneDefinition.code === code)?.actualTime ?? null;
  return { ata: byCode(ATA_CODE), atd: byCode(ATD_CODE) };
}

function toTaskView(task: TaskWithRelations, thresholds: DeviationThresholds): TaskView {
  const { flight } = task;
  const { params, milestones, parts, frozen, frozenSegments } = templateFor(task);
  const records = new Map<string, RecordInfo>(
    task.records.map((r) => [
      r.milestoneDefinitionId,
      {
        actualTime: r.actualTime,
        recordedBy: r.recordedBy,
        recordedAt: r.recordedAt,
        updatedBy: r.updatedBy,
        updatedAt: r.updatedAt,
        byTrainee: r.byTrainee,
        updatedByTrainee: r.updatedByTrainee,
      },
    ]),
  );
  const timeline = computeTimeline({
    flight,
    params,
    milestones,
    recorded: new Map([...records].map(([id, r]) => [id, r.actualTime])),
    thresholds,
    templateParts: parts,
    primaryRecords: primaryRecordsFor(task),
  });
  const departureAgentId = effectiveDepartureAgentId(
    timeline.shape.type,
    task.arrivalAgentId,
    task.departureAgentId,
  );

  return {
    id: task.id,
    status: task.status,
    taskType: { ...task.taskType, label: taskLabel(task) },
    ruleId: task.ruleId,
    surplus: task.need === "SURPLUS",
    isPrimary: task.isPrimary,
    templateParts: parts,
    flight: {
      id: flight.id,
      airlineId: flight.airlineId,
      aircraftType: flight.aircraftType,
      handledParts: flight.handledParts,
      airlineHandledParts: flight.airline.handledParts,
      primaryFallback: flight.primaryFallback,
      inboundFlightNumber: flight.inboundFlightNumber,
      outboundFlightNumber: flight.outboundFlightNumber,
      stand: flight.stand,
      sta: flight.sta,
      eta: flight.eta,
      std: flight.std,
      etd: flight.etd,
      ata: flight.ata,
      atd: flight.atd,
      airline: { name: flight.airline.name, iataCode: flight.airline.iataCode },
      templateName: task.template.name,
      etaInfo: flight.eta
        ? { source: flight.etaSource, note: flight.etaNote, by: flight.etaRecordedBy, at: flight.etaRecordedAt }
        : null,
      etdInfo: flight.etd
        ? { source: flight.etdSource, note: flight.etdNote, by: flight.etdRecordedBy, at: flight.etdRecordedAt }
        : null,
      arrivalCancellation: flight.arrivalCancelled
        ? { by: flight.arrivalCancelledBy, at: flight.arrivalCancelledAt }
        : null,
      departureCancellation: flight.departureCancelled
        ? { by: flight.departureCancelledBy, at: flight.departureCancelledAt }
        : null,
      arrivalCancelled: flight.arrivalCancelled,
      departureCancelled: flight.departureCancelled,
      arrivalMissing: flight.arrivalMissing,
      departureMissing: flight.departureMissing,
    },
    late: lateness(flight, timeline, thresholds.yellowMax),
    arrivalAgent: task.arrivalAgent,
    departureAgent: task.departureAgent,
    effectiveDepartureAgent:
      departureAgentId === task.arrivalAgentId ? task.arrivalAgent : task.departureAgent,
    params,
    milestones,
    frozen,
    frozenSegments,
    records,
    timeline,
    ojt: task.ojtSessions.map((session) => ({
      id: session.id,
      part: session.part,
      trainee: session.trainee,
      process: session.process,
      addedBy: session.addedBy,
      addedAt: session.addedAt,
      verdict: session.verdict,
      comment: session.comment,
      metrics: readMetrics(session.metrics),
      mentor: session.mentor,
      evaluatedAt: session.evaluatedAt,
    })),
  };
}

/**
 * The inputs of the permission rules for a task, its trainees too
 * (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
 */
export function taskAssignment(task: TaskView) {
  const traineeOf = (part: Part) => task.ojt.find((session) => session.part === part)?.trainee.id ?? null;
  return {
    arrivalAgentId: task.arrivalAgent?.id ?? null,
    departureAgentId: task.departureAgent?.id ?? null,
    type: task.timeline.shape.type,
    arrivalTraineeId: traineeOf("ARRIVAL_PART"),
    departureTraineeId: traineeOf("DEPARTURE_PART"),
  };
}

/** The segments of the task's template, for the snapshot of a completed task (docs/tervek/feladat-idovonal.md, "Szakaszok"). */
export async function loadTaskSegments(taskId: string): Promise<SegmentDef[]> {
  const rows = await prisma.templateSegment.findMany({ where: { template: { tasks: { some: { id: taskId } } } }, orderBy: { order: "asc" } });
  return rows.map(toSegmentDef);
}

/**
 * The timeline of a task as its views show it (docs/tervek/feladat-idovonal.md,
 * "Hol látszik"); null when it has no segments.
 */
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

export async function getTaskView(id: string, db: Db = prisma): Promise<TaskView | null> {
  const [task, settings] = await Promise.all([
    db.task.findUnique({ where: { id, ...SHOWN }, include: taskInclude }),
    getSettings(),
  ]);
  return task ? toTaskView(task, settings.deviationThresholds) : null;
}

/**
 * Turnarounds that show on the given Budapest day (docs/spec/jaratok.md,
 * "Nézetek"): the day their arrival anchor or effective departure falls on,
 * ordered by the arrival anchor. With several tasks per flight
 * (docs/spec/jaratok.md, "Feladattípusok") the day and the order are the
 * flight's, from its primary task, and a flight's tasks come together. The
 * database fetches a wider set by the stored times; tasksForDay decides. `keep`
 * narrows the result after the day is decided, so a flight still counts by its
 * primary task when that is not among the ones kept.
 */
export async function listTaskViewsForDay(
  localDate: string,
  keep: (view: TaskView) => boolean = () => true,
  options: { personId?: string } = {},
): Promise<TaskView[]> {
  const day = localDayRange(localDate);
  const window = candidateWindow(day);
  const inWindow = { gte: window.start, lt: window.end };
  const settings = await getSettings();
  const tasks = await prisma.task.findMany({
    where: {
      ...SHOWN,
      AND: [
        {
          // Every task of a flight comes along: the day is the flight's.
          flight: {
            OR: [
              { sta: inWindow },
              { eta: inWindow },
              { ata: inWindow },
              { std: inWindow },
              { etd: inWindow },
              { atd: inWindow },
              // An agent's ATA or ATD record can be the effective actual (time rule 9).
              {
                tasks: {
                  some: {
                    records: {
                      some: { actualTime: inWindow, milestoneDefinition: { code: { in: [ATA_CODE, ATD_CODE] } } },
                    },
                  },
                },
              },
            ],
          },
        },
        // Only the flights the person works on, with all their tasks
        // (docs/spec/jaratok.md, "Nézetek"): the same as flightsWorkedOn, in
        // the database.
        ...(options.personId
          ? [
              {
                flight: {
                  tasks: {
                    some: {
                      OR: [
                        { arrivalAgentId: options.personId },
                        { departureAgentId: options.personId },
                        { ojtSessions: { some: { traineeId: options.personId } } },
                      ],
                    },
                  },
                },
              },
            ]
          : []),
      ],
    },
    include: taskInclude,
  });
  const views = tasks.map((task) => toTaskView(task, settings.deviationThresholds));
  return tasksForDay(
    views,
    (view) => ({ flightId: view.flight.id, isPrimary: view.isPrimary, sortKey: view.taskType.label }),
    (view) => dayAnchors(view.timeline),
    day,
  ).filter(keep);
}

/**
 * The flights of a day without a task to show: the rules ask for none, or its
 * part is not handled (docs/tervek/feladat-szabalyok.md, "Kiértékelés"). By
 * their stored times, as there is no task to calculate with.
 */
export async function listFlightsWithoutTask(localDate: string) {
  const { start, end } = localDayRange(localDate);
  const flights = await prisma.flight.findMany({
    where: {
      tasks: { none: SHOWN },
      OR: (["sta", "eta", "ata", "std", "etd", "atd"] as const).map((time) => ({ [time]: { gte: start, lt: end } })),
    },
    include: { airline: { select: { name: true, handledParts: true } } },
  });
  const within = (time: Date | null) => !!time && time >= start && time < end;
  return flights
    .filter((f) => within(f.ata ?? f.eta ?? f.sta) || within(f.atd ?? f.etd ?? f.std))
    .sort((a, b) => +(a.sta ?? a.std)! - +(b.sta ?? b.std)!);
}

/** The other tasks of a flight (docs/spec/jaratok.md, "Feladattípusok"), with what the permission rules need. */
export async function listFlightTasks(flightId: string) {
  const tasks = await prisma.task.findMany({
    where: { flightId, ...SHOWN },
    select: {
      id: true,
      number: true,
      rule: { select: { count: true } },
      isPrimary: true,
      arrivalAgentId: true,
      departureAgentId: true,
      taskType: { select: { name: true, code: true } },
    },
  });
  return tasks
    .map((task) => ({ ...task, taskType: { ...task.taskType, label: taskLabel(task) } }))
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.taskType.label.localeCompare(b.taskType.label));
}

/**
 * The day's tasks per flight, in list order (docs/spec/jaratok.md,
 * "Feladattípusok"). listTaskViewsForDay keeps a flight's tasks together with
 * the primary one first, so it leads.
 */
export function groupByFlight(tasks: readonly TaskView[]): { primary: TaskView; tasks: TaskView[] }[] {
  const groups: { primary: TaskView; tasks: TaskView[] }[] = [];
  for (const task of tasks) {
    const last = groups.at(-1);
    if (last && last.primary.flight.id === task.flight.id) last.tasks.push(task);
    else groups.push({ primary: task, tasks: [task] });
  }
  return groups;
}

/**
 * The agents actually working each part of a flight, over all its tasks
 * (who sees and sends its messages: docs/spec/uzenetek.md, "Jogosultságok"). A
 * quick turnaround's departure is its arrival agent's (time rule 8).
 */
export async function flightPartAgents(flightId: string): Promise<{ arrival: string[]; departure: string[] }> {
  const tasks = await prisma.task.findMany({ where: { flightId, ...SHOWN }, select: { id: true } });
  const views = (await Promise.all(tasks.map((task) => getTaskView(task.id)))).filter((view): view is TaskView => !!view);
  const ids = (list: (string | null | undefined)[]) => [...new Set(list.filter((id): id is string => !!id))];
  return {
    arrival: ids(views.map((view) => view.arrivalAgent?.id)),
    departure: ids(views.map((view) => view.effectiveDepartureAgent?.id)),
  };
}

/** The primary task of a flight (docs/spec/jaratok.md, "Feladattípusok": flight-level display follows it). */
export async function primaryTaskView(flightId: string): Promise<TaskView | null> {
  const primary = await prisma.task.findFirst({ where: { flightId, isPrimary: true }, select: { id: true } });
  return primary ? getTaskView(primary.id) : null;
}

/** Whether the person works on a task: as its arrival or departure agent, or as a trainee on it. */
export function worksOnTask(view: Pick<TaskView, "arrivalAgent" | "departureAgent" | "ojt">, personId: string): boolean {
  return view.arrivalAgent?.id === personId || view.departureAgent?.id === personId || view.ojt.some((session) => session.trainee.id === personId);
}

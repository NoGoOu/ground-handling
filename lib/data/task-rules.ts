import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { loadRuleBook, type Db, type RuleBook } from "@/lib/data/rule-book";
import { getTaskView, type TaskView } from "@/lib/data/tasks";
import { loadQualificationContext } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { taskShortfalls } from "@/lib/qualifications";
import { evaluateFlight, taskValues, type NeededTask, type TaskValues } from "@/lib/task-rules/evaluate";
import { addChanges, countChanges, noChanges, type ChangeCounts } from "@/lib/task-rules/changes";
import { primaryOf, reconcile } from "@/lib/task-rules/reconcile";
import { localDayRange, toLocalDate } from "@/lib/time";
import { toSegmentDef } from "@/lib/timeline/segments";
import { toSource, type SourceSegment } from "@/lib/timeline/source";
import type { MilestoneDef, TemplateParams, TemplateParts } from "@/lib/turnaround";

// The database side of the task rules (docs/spec/feladat-szabalyok.md): the
// tasks of the flights follow them. The evaluation is pure (lib/task-rules).

/**
 * Writes an airline's task types and templates as rules, times and milestone
 * sets, under the same ids: the migration did the same to the airlines there
 * were ("Lépésterv" 1). For the airlines the seed and the scripts make; the
 * admin changes the rules themselves (lib/data/rule-setup.ts).
 */
export async function syncAirlineRules(tx: Db, airlineId: string): Promise<void> {
  const airline = await tx.airline.findUniqueOrThrow({
    where: { id: airlineId },
    select: {
      iataCode: true,
      templates: { include: { milestones: { orderBy: { order: "asc" } }, segments: { orderBy: [{ case: "asc" }, { order: "asc" }] } } },
      taskTypes: {
        include: { taskType: { select: { name: true } }, requirements: { select: { part: true, qualificationId: true } } },
        orderBy: [{ isPrimary: "desc" }, { taskType: { code: "asc" } }],
      },
    },
  });
  const { iataCode, templates, taskTypes } = airline;

  for (const template of templates) {
    const items = template.milestones.map(({ order, code, name, anchor, offsetMinutes, required, part }) => ({ order, code, name, anchor, offsetMinutes, required, part }));
    // The admin may have a set of this name already.
    const wanted = `${iataCode} ${template.name}`;
    const taken = await tx.milestoneSet.count({ where: { name: wanted, id: { not: template.id } } });
    const name = taken > 0 ? `${wanted} (${template.id})` : wanted;
    await tx.milestoneSet.upsert({
      where: { id: template.id },
      create: { id: template.id, name, items: { create: items } },
      update: { name, items: { deleteMany: {}, create: items } },
    });
  }

  const ids = taskTypes.map((type) => type.id);
  await tx.taskRule.deleteMany({ where: { id: { notIn: ids }, allAirlines: false, airlines: { some: { airlineId } } } });
  await tx.airlineTime.deleteMany({ where: { id: { notIn: ids }, airlineId } });

  let order = (await tx.taskRule.aggregate({ _max: { order: true } }))._max.order ?? 0;
  for (const type of taskTypes) {
    const template = templates.find((t) => t.id === type.templateId)!;
    const params = {
      milestoneSetId: template.id,
      minTurnaroundMinutes: template.minTurnaroundMinutes,
      beforeArrivalMinutes: template.beforeArrivalMinutes,
      afterArrivalMinutes: template.afterArrivalMinutes,
      beforeDepartureMinutes: template.beforeDepartureMinutes,
      afterDepartureMinutes: template.afterDepartureMinutes,
      minBreakMinutes: template.minBreakMinutes,
    };
    const wanted = `${iataCode} – ${type.taskType.name}`;
    const taken = await tx.taskRule.count({ where: { name: wanted, id: { not: type.id } } });
    const rule = {
      name: taken > 0 ? `${wanted} (${type.id})` : wanted,
      active: type.active,
      taskTypeId: type.taskTypeId,
      isPrimary: type.isPrimary,
      arrivalPart: template.arrivalPart,
      departurePart: template.departurePart,
      ...params,
    };
    const time = {
      ...params,
      segments: template.segments.length > 0 ? (toSource(template.segments.map(toSegmentDef), template.milestones) as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    };
    await tx.taskRule.upsert({
      where: { id: type.id },
      create: { id: type.id, order: (order += 10), ...rule, airlines: { create: { airlineId } }, requirements: { create: type.requirements } },
      update: { ...rule, requirements: { deleteMany: {}, create: type.requirements } },
    });
    await tx.airlineTime.upsert({
      where: { id: type.id },
      create: { id: type.id, airlineId, taskTypeId: type.taskTypeId, ...time, requirements: { create: type.requirements } },
      update: { ...time, requirements: { deleteMany: {}, create: type.requirements } },
    });
  }
}

const taskSelect = {
  id: true,
  taskTypeId: true,
  number: true,
  isPrimary: true,
  need: true,
  status: true,
  ruleId: true,
  templateId: true,
  arrivalAgentId: true,
  departureAgentId: true,
  _count: { select: { records: true, ojtSessions: true, practicalExams: true } },
} satisfies Prisma.TaskSelect;

const templateSelect = {
  id: true,
  airlineId: true,
  taskTypeId: true,
  arrivalPart: true,
  departurePart: true,
  minTurnaroundMinutes: true,
  beforeArrivalMinutes: true,
  afterArrivalMinutes: true,
  beforeDepartureMinutes: true,
  afterDepartureMinutes: true,
  minBreakMinutes: true,
  milestones: { orderBy: { order: "asc" } },
  segments: { orderBy: [{ case: "asc" }, { order: "asc" }] },
} satisfies Prisma.TurnaroundTemplateSelect;

type TemplateRow = Prisma.TurnaroundTemplateGetPayload<{ select: typeof templateSelect }>;

/** What makes two templates the same; their ids and names do not count. */
function contentKey(parts: TemplateParts, params: TemplateParams, milestones: readonly Omit<MilestoneDef, "id">[], segments: readonly SourceSegment[]): string {
  const position = new Map(segments.map((s) => [s.id, `${s.case}|${s.parentId ? "part" : ""}|${s.order}`]));
  return JSON.stringify([
    parts.arrival,
    parts.departure,
    params.minTurnaroundMinutes,
    params.beforeArrivalMinutes,
    params.afterArrivalMinutes,
    params.beforeDepartureMinutes,
    params.afterDepartureMinutes,
    params.minBreakMinutes,
    [...milestones].sort((a, b) => a.order - b.order).map((m) => [m.code, m.name, m.anchor, m.offsetMinutes, m.required, m.part]),
    segments
      .map((s) => [s.case, s.parentId ? position.get(s.parentId) : null, s.order, s.name, s.color, s.start.anchor, s.start.offsetMinutes, s.start.milestoneCode, s.end.anchor, s.end.offsetMinutes, s.end.milestoneCode])
      .map((row) => JSON.stringify(row))
      .sort(),
  ]);
}

const rowKey = (row: TemplateRow) =>
  contentKey({ arrival: row.arrivalPart, departure: row.departurePart }, row, row.milestones, toSource(row.segments.map(toSegmentDef), row.milestones));

/**
 * The templates the rules put together: one row for each different content of
 * an airline's task type, made when first needed and never changed, so a
 * started task keeps the one it has.
 */
class TemplateVersions {
  private readonly known = new Map<string, Map<string, string>>();

  constructor(
    private readonly db: Db,
    private readonly book: RuleBook,
  ) {}

  async idFor(airlineId: string, taskTypeId: string, values: TaskValues): Promise<string> {
    const owner = `${airlineId}|${taskTypeId}`;
    let versions = this.known.get(owner);
    if (!versions) {
      const rows = await this.db.turnaroundTemplate.findMany({ where: { airlineId, taskTypeId }, select: templateSelect, orderBy: { id: "asc" } });
      versions = new Map(rows.map((row) => [rowKey(row), row.id]));
      this.known.set(owner, versions);
    }
    const { parts, params, segments } = values;
    const set = this.book.sets.get(values.milestoneSetId)!;
    const milestones = set.milestones.filter((m) => (m.part === "ARRIVAL_PART" ? parts.arrival : parts.departure));
    // A link to a milestone the set does not have is dropped.
    const codes = new Set(milestones.map((m) => m.code));
    const linked = segments.map((s) => {
      const side = (end: SourceSegment["start"]) => (end.milestoneCode && !codes.has(end.milestoneCode) ? { ...end, milestoneCode: null } : end);
      return { ...s, start: side(s.start), end: side(s.end) };
    });
    const key = contentKey(parts, params, milestones, linked);
    const found = versions.get(key);
    if (found) return found;

    const { id, milestones: made } = await this.db.turnaroundTemplate.create({
      data: { airlineId, taskTypeId, name: set.name, arrivalPart: parts.arrival, departurePart: parts.departure, ...params, milestones: { create: milestones } },
      select: { id: true, milestones: { select: { id: true, code: true } } },
    });
    const milestoneId = new Map(made.map((m) => [m.code, m.id]));
    const segmentId = new Map(linked.map((s) => [s.id, randomUUID()]));
    // The parents first: their parts point at them.
    await this.db.templateSegment.createMany({
      data: [...linked]
        .sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId))
        .map((s) => ({
          id: segmentId.get(s.id)!,
          templateId: id,
          case: s.case,
          parentId: s.parentId ? (segmentId.get(s.parentId) ?? null) : null,
          order: s.order,
          name: s.name,
          color: s.color,
          startAnchor: s.start.anchor,
          startOffsetMinutes: s.start.offsetMinutes,
          startMilestoneId: s.start.milestoneCode ? milestoneId.get(s.start.milestoneCode)! : null,
          endAnchor: s.end.anchor,
          endOffsetMinutes: s.end.offsetMinutes,
          endMilestoneId: s.end.milestoneCode ? milestoneId.get(s.end.milestoneCode)! : null,
        })),
    });
    versions.set(key, id);
    return id;
  }
}

/**
 * What the agents of a task have no valid qualification for, each on the day
 * their window starts (docs/spec/kepzes.md, "Követelmények"). On a long
 * turnaround it is enough when either of the two lacks it.
 */
async function lacking(db: Db, taskId: string, qualificationIds: readonly string[]): Promise<Set<string>> {
  const view = await getTaskView(taskId, db);
  const agents = { arrivalAgentId: view?.arrivalAgent?.id ?? null, departureAgentId: view?.effectiveDepartureAgent?.id ?? null };
  const ids = [agents.arrivalAgentId, agents.departureAgentId].filter((id): id is string => !!id);
  if (!view || ids.length === 0) return new Set();
  const context = await loadQualificationContext(ids, db);
  return new Set(
    qualificationIds.filter((qualificationId) => {
      const both = (["ARRIVAL_PART", "DEPARTURE_PART"] as const).map((part) => ({ part, qualificationId, active: true }));
      return taskShortfalls(view.timeline.shape.windows, agents, both, context.recordsOf, toLocalDate).length > 0;
    }),
  );
}

/**
 * Brings the tasks of the flights to what the rules give now
 * (docs/spec/feladat-szabalyok.md, "Kiértékelés"), in the caller's
 * transaction: after a flight is made, and after every change the rules look
 * at. Returns the flights left without a task to show.
 */
export async function applyTaskRules(tx: Db, flightIds: readonly string[], known?: RuleBook): Promise<string[]> {
  if (flightIds.length === 0) return [];
  // One at a time per flight: the Ikarus refresh writes from a process of its own.
  await tx.$queryRaw`SELECT "id" FROM "Flight" WHERE "id" IN (${Prisma.join([...flightIds])}) ORDER BY "id" FOR UPDATE`;
  const book = known ?? (await loadRuleBook(tx));
  const active = await tx.qualification.findMany({ where: { active: true, missingInRules: { some: { active: true } } }, select: { id: true } });
  const asked = active.map((q) => q.id);
  const versions = new TemplateVersions(tx, book);
  const flights = await tx.flight.findMany({
    where: { id: { in: [...flightIds] } },
    select: {
      id: true,
      airlineId: true,
      stand: true,
      aircraftType: true,
      sta: true,
      std: true,
      handledParts: true,
      primaryFallback: true,
      airline: { select: { handledParts: true } },
      tasks: { select: taskSelect },
    },
  });

  const created: Prisma.TaskCreateManyInput[] = [];
  const empty: string[] = [];
  for (const flight of flights) {
    const cargo = book.isCargo(flight);
    const facts = {
      airlineId: flight.airlineId,
      cargo,
      bridge: book.bridgeOf(flight.stand),
      parts: { arrival: !!flight.sta, departure: !!flight.std },
      handled: flight.handledParts ?? flight.airline.handledParts,
    };
    const existing = flight.tasks.map((task) => ({
      ...task,
      started: task.status !== "PLANNED" || task._count.records > 0,
      assigned: !!task.arrivalAgentId || !!task.departureAgentId || task._count.ojtSessions > 0 || task._count.practicalExams > 0,
    }));
    // First without the rules about the primary task's agent, which tells who that is.
    let evaluation = evaluateFlight(facts, book.rules);
    const primary = asked.length > 0 ? primaryOf(existing, evaluation) : null;
    if (primary && (primary.arrivalAgentId || primary.departureAgentId)) {
      const lacks = await lacking(tx, primary.id, asked);
      if (lacks.size > 0) evaluation = evaluateFlight(facts, book.rules, (id) => lacks.has(id));
    }

    const templateOf = (needed: NeededTask) => versions.idFor(flight.airlineId, needed.taskTypeId, taskValues(needed.rule, flight.airlineId, cargo, book.times));
    const { create, tasks } = reconcile(existing, evaluation);
    // One primary task at a time (the database checks it): the old one gives it up first.
    const old = existing.find((task) => task.isPrimary);
    if (old && !tasks.some((change) => change.id === old.id && change.isPrimary)) {
      await tx.task.update({ where: { id: old.id }, data: { isPrimary: false } });
      old.isPrimary = false;
    }
    for (const [i, change] of tasks.entries()) {
      const before = existing[i];
      const data = {
        need: change.need,
        isPrimary: change.isPrimary,
        ...(change.values ? { ruleId: change.values.rule.id, templateId: await templateOf(change.values) } : {}),
      };
      if ((Object.keys(data) as (keyof typeof data)[]).some((key) => data[key] !== before[key])) await tx.task.update({ where: { id: change.id }, data });
    }
    for (const { needed, isPrimary } of create) {
      created.push({ flightId: flight.id, taskTypeId: needed.taskTypeId, number: needed.number, isPrimary, ruleId: needed.rule.id, templateId: await templateOf(needed) });
    }
    if (create.length === 0 && tasks.every((task) => task.need === "NOT_NEEDED")) empty.push(flight.id);
    if (flight.primaryFallback !== evaluation.primaryFallback) {
      await tx.flight.update({ where: { id: flight.id }, data: { primaryFallback: evaluation.primaryFallback } });
    }
  }
  if (created.length > 0) await tx.task.createMany({ data: created });
  return empty;
}

/**
 * Per flight, the qualifications that save it a task (docs/spec/kioszto.md,
 * "Hogyan oszt ki", "Jogosítástól függő task"): without one of these the
 * primary task's agent needs somebody else for it. Only flights with any.
 */
export async function savingQualifications(flights: readonly TaskView["flight"][]): Promise<Map<string, string[]>> {
  const book = await loadRuleBook();
  const inactive = new Set((await prisma.qualification.findMany({ where: { active: false }, select: { id: true } })).map((q) => q.id));
  const asked = [...new Set(book.rules.flatMap((rule) => (rule.active && rule.missingQualificationId ? [rule.missingQualificationId] : [])))].filter((id) => !inactive.has(id)).sort();
  if (asked.length === 0) return new Map();
  return new Map(
    flights.flatMap((flight) => {
      const facts = {
        airlineId: flight.airlineId,
        cargo: book.isCargo(flight),
        bridge: book.bridgeOf(flight.stand),
        parts: { arrival: !!flight.sta, departure: !!flight.std },
        handled: flight.handledParts ?? flight.airlineHandledParts,
      };
      const without = evaluateFlight(facts, book.rules).tasks.length;
      const saving = asked.filter((id) => evaluateFlight(facts, book.rules, (lacked) => lacked === id).tasks.length > without);
      return saving.length > 0 ? [[flight.id, saving] as const] : [];
    }),
  );
}

/** Not yet gone, and at most a day behind its schedule: the tasks of the past stay as they were. */
const upcoming = (now: Date): Prisma.FlightWhereInput => {
  const from = { gte: new Date(now.getTime() - 24 * 60 * 60_000) };
  return { atd: null, OR: [{ sta: from }, { std: from }] };
};

/** No task of the flight is started: its tasks follow the rules as they are now. */
const NOT_STARTED = { tasks: { none: { OR: [{ status: { not: "PLANNED" } }, { records: { some: {} } }] } } } satisfies Prisma.FlightWhereInput;

/**
 * After an agent's qualifications change: the flights whose primary task is
 * theirs, when a rule asks about it.
 */
export async function reevaluateAgentFlights(userId: string, now = new Date()): Promise<void> {
  if ((await prisma.taskRule.count({ where: { active: true, missingQualificationId: { not: null } } })) === 0) return;
  const flights = await prisma.flight.findMany({
    where: { AND: [upcoming(now), { tasks: { some: { isPrimary: true, OR: [{ arrivalAgentId: userId }, { departureAgentId: userId }] } } }] },
    select: { id: true },
  });
  await reevaluate(flights.map((f) => f.id));
}

/** After the rules, the times or the tables they look at change: the flights nobody has started yet, of one airline or all. */
export async function reevaluateUpcoming(airlineId?: string, now = new Date()): Promise<number> {
  const flights = await prisma.flight.findMany({ where: { ...upcoming(now), ...(airlineId ? { airlineId } : {}), ...NOT_STARTED }, select: { id: true }, orderBy: { id: "asc" } });
  await reevaluate(flights.map((f) => f.id));
  return flights.length;
}

/** In small transactions, so that a season does not hold up the work on the day. */
async function inBatches(flightIds: readonly string[], work: (tx: Db, batch: string[], book: RuleBook) => Promise<unknown>): Promise<void> {
  const book = await loadRuleBook();
  for (let i = 0; i < flightIds.length; i += 200) {
    await prisma
      .$transaction((tx) => work(tx, flightIds.slice(i, i + 200), book), { timeout: 60_000, maxWait: 10_000 })
      .catch((error: unknown) => {
        if (!(error instanceof DryRun)) throw error;
      });
  }
}

/** Thrown at the end of a batch to take it back. */
class DryRun extends Error {}

const reevaluate = (flightIds: readonly string[]) => inBatches(flightIds, applyTaskRules);

export interface PastReevaluation {
  /** The flights looked at, and the ones left alone because a task of theirs is started. */
  flights: number;
  started: number;
  /** Left without a task to show. */
  empty: number;
  tasks: ChangeCounts;
}

/**
 * Brings every flight from the day on to the rules as they are now, the ones
 * that are gone too, so that the days that stand for the days to come follow
 * them (docs/tervek/szerver.md, "A mintanap"). Without `write` each batch is
 * calculated and taken back.
 */
export async function reevaluateFrom(day: string, { write }: { write: boolean }): Promise<PastReevaluation> {
  const from = { gte: localDayRange(day).start };
  const since = { OR: [{ sta: from }, { std: from }] } satisfies Prisma.FlightWhereInput;
  const [flights, all] = await Promise.all([
    prisma.flight.findMany({ where: { ...since, ...NOT_STARTED }, select: { id: true }, orderBy: { id: "asc" } }),
    prisma.flight.count({ where: since }),
  ]);
  const result: PastReevaluation = { flights: flights.length, started: all - flights.length, empty: 0, tasks: noChanges() };
  const states = (tx: Db, flightIds: string[]) =>
    tx.task.findMany({ where: { flightId: { in: flightIds } }, select: { id: true, need: true, isPrimary: true, ruleId: true, templateId: true } });
  await inBatches(flights.map((f) => f.id), async (tx, batch, book) => {
    const before = await states(tx, batch);
    const empty = await applyTaskRules(tx, batch, book);
    result.tasks = addChanges(result.tasks, countChanges(before, await states(tx, batch)));
    result.empty += empty.length;
    if (!write) throw new DryRun();
  });
  return result;
}

import { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/lib/data/rule-book";
import { reevaluateUpcoming } from "@/lib/data/task-rules";
import { AD_HOC_TASK_TYPE } from "@/lib/data/task-types";
import { prisma } from "@/lib/db";
import type { RuleRow, Setup, TimeRow } from "@/lib/rule-sheets/columns";
import { keyOf } from "@/lib/rule-sheets/columns";
import { changesOf, checkSetup, contentOf, isForAll, mergeSetup, setsByName, type Problem, type SheetChange, type SheetsRead } from "@/lib/rule-sheets/setup";
import { messages } from "@/lib/messages";
import { partsOf, type HandledParts } from "@/lib/task-rules/evaluate";
import { starterSource } from "@/lib/timeline/source";
import { starterSegments } from "@/lib/timeline/starter";
import type { TemplateParams } from "@/lib/turnaround";

// The airlines, the rules and their tables in the database, as the sheets have
// them (docs/spec/feladat-szabalyok.md, "Beolvasás Excelből"). The Excel file
// and the admin forms are checked and written here, the same way.

const ALL = messages.ruleSheets.allAirlines;

export interface LoadedSetup {
  setup: Setup;
  /** Qualification ids by code. */
  qualifications: Map<string, string>;
  /** Rules tasks were made by. */
  usedRules: Set<string>;
}

const handled = (row: { arrivalPart: boolean; departurePart: boolean }): HandledParts =>
  row.arrivalPart && row.departurePart ? "BOTH" : row.arrivalPart ? "ARRIVAL" : "DEPARTURE";

function paramsOf<T extends { [K in keyof TemplateParams]: number | null }>(row: T) {
  const { minTurnaroundMinutes, beforeArrivalMinutes, afterArrivalMinutes, beforeDepartureMinutes, afterDepartureMinutes, minBreakMinutes } = row;
  return { minTurnaroundMinutes, beforeArrivalMinutes, afterArrivalMinutes, beforeDepartureMinutes, afterDepartureMinutes, minBreakMinutes } as Pick<T, keyof TemplateParams>;
}

export async function loadSetup(db: Db = prisma): Promise<LoadedSetup> {
  const required = { select: { part: true, qualification: { select: { code: true } } } } as const;
  const airlines = await db.airline.findMany({ orderBy: { iataCode: "asc" } });
  const rules = await db.taskRule.findMany({
    include: {
      airlines: { select: { excluded: true, airline: { select: { iataCode: true } } } },
      taskType: { select: { code: true } },
      milestoneSet: { select: { name: true } },
      missingQualification: { select: { code: true } },
      requirements: required,
    },
    orderBy: [{ order: "asc" }, { id: "asc" }],
  });
  const times = await db.airlineTime.findMany({
    include: { airline: { select: { iataCode: true } }, taskType: { select: { code: true } }, milestoneSet: { select: { name: true } }, requirements: required },
    orderBy: [{ airline: { iataCode: "asc" } }, { taskType: { code: "asc" } }, { character: "asc" }],
  });
  const stands = await db.stand.findMany({ orderBy: { code: "asc" } });
  const aircraftTypes = await db.aircraftType.findMany({ orderBy: { code: "asc" } });
  const taskTypes = await db.taskType.findMany({ where: { id: { not: AD_HOC_TASK_TYPE.id } }, orderBy: { code: "asc" } });
  const sets = await db.milestoneSet.findMany({ include: { items: { orderBy: { order: "asc" } } }, orderBy: { name: "asc" } });
  const qualifications = await db.qualification.findMany({ select: { id: true, code: true } });
  const used = await db.task.findMany({ where: { ruleId: { not: null } }, distinct: ["ruleId"], select: { ruleId: true } });
  const usedIds = new Set(used.map((task) => task.ruleId));

  type Required = { part: string; qualification: { code: string } }[];
  const codes = (rows: Required, part: string) => rows.filter((r) => r.part === part).map((r) => r.qualification.code).sort();
  const requirements = (rows: Required) => ({ requiredArrival: codes(rows, "ARRIVAL_PART"), requiredDeparture: codes(rows, "DEPARTURE_PART") });
  const listed = (rows: { excluded: boolean; airline: { iataCode: string } }[], excluded: boolean) =>
    rows.filter((r) => r.excluded === excluded).map((r) => r.airline.iataCode).sort();
  return {
    setup: {
      airlines: airlines.map((a) => ({ id: a.id, code: a.iataCode, name: a.name, handling: a.handling, character: a.character, handledParts: a.handledParts, note: a.note })),
      rules: rules.map((r) => ({
        id: r.id,
        order: r.order,
        name: r.name,
        active: r.active,
        airlines: r.allAirlines ? [ALL] : listed(r.airlines, false),
        except: listed(r.airlines, true),
        character: r.character,
        stand: r.stand,
        missing: r.missingQualification?.code ?? null,
        taskType: r.taskType.code,
        count: r.count,
        isPrimary: r.isPrimary,
        parts: handled(r),
        set: r.milestoneSet.name,
        ...paramsOf(r),
        ...requirements(r.requirements),
        note: r.note,
      })),
      times: times.map((row) => ({
        id: row.id,
        airline: row.airline.iataCode,
        taskType: row.taskType.code,
        character: row.character,
        set: row.milestoneSet?.name ?? null,
        ...paramsOf(row),
        ...requirements(row.requirements),
        note: row.note,
      })),
      stands: stands.map(({ code, bridge, note }) => ({ code, bridge, note })),
      aircraftTypes: aircraftTypes.map(({ code, cargo, note }) => ({ code, cargo, note })),
      taskTypes: taskTypes.map(({ code, name }) => ({ code, name })),
      sets: sets.flatMap((set) =>
        set.items.map(({ order, code, name, anchor, offsetMinutes, required, part }) => ({ set: set.name, order, code, name, anchor, offsetMinutes, required, part })),
      ),
    },
    qualifications: new Map(qualifications.map((q) => [q.code, q.id])),
    usedRules: new Set(rules.filter((r) => usedIds.has(r.id)).map((r) => r.name)),
  };
}

/** Writes what differs. The setup has been checked: every code in it is there. */
async function writeSetup(tx: Db, { setup: before, qualifications }: LoadedSetup, after: Setup): Promise<void> {
  /** The rows that are new or say something else, with the one they replace. */
  const changed = <K extends keyof Setup>(sheet: K) => {
    const same = (a: object, b: object) => ((b as { id?: string }).id ? (a as { id?: string }).id === (b as { id?: string }).id : keyOf(sheet, a) === keyOf(sheet, b));
    return (after[sheet] as Setup[K][number][])
      .map((row) => ({ row, old: (before[sheet] as Setup[K][number][]).find((b) => same(b, row)) }))
      .filter(({ row, old }) => !old || contentOf(sheet, old) !== contentOf(sheet, row));
  };
  const gone = (sheet: "stands" | "aircraftTypes") => {
    const kept = new Set(after[sheet].map((row) => row.code));
    return before[sheet].map((row) => row.code).filter((code) => !kept.has(code));
  };

  for (const { row } of changed("taskTypes")) await tx.taskType.upsert({ where: { code: row.code }, create: row, update: { name: row.name } });
  for (const { row, old } of changed("airlines")) {
    const { code: iataCode, name, handling, character, handledParts, note } = row;
    const data = { iataCode, name, handling, character, handledParts, note };
    if (old) await tx.airline.update({ where: { iataCode: old.code }, data });
    else await tx.airline.create({ data });
  }
  await tx.stand.deleteMany({ where: { code: { in: gone("stands") } } });
  for (const { row, old } of changed("stands")) {
    if (old) await tx.stand.updateMany({ where: { code: old.code }, data: row });
    else await tx.stand.create({ data: row });
  }
  await tx.aircraftType.deleteMany({ where: { code: { in: gone("aircraftTypes") } } });
  for (const { row } of changed("aircraftTypes")) await tx.aircraftType.upsert({ where: { code: row.code }, create: row, update: row });

  const [oldSets, sets] = [setsByName(before.sets), setsByName(after.sets)];
  for (const [name, items] of sets) {
    const old = oldSets.get(name);
    if (old && JSON.stringify(old.map((i) => contentOf("sets", i))) === JSON.stringify(items.map((i) => contentOf("sets", i)))) continue;
    const create = items.map(({ order, code, name, anchor, offsetMinutes, required, part }) => ({ order, code, name, anchor, offsetMinutes, required, part }));
    await tx.milestoneSet.upsert({ where: { name }, create: { name, items: { create } }, update: { items: { deleteMany: {}, create } } });
  }

  const airlineId = new Map((await tx.airline.findMany({ select: { id: true, iataCode: true } })).map((a) => [a.iataCode, a.id]));
  const taskTypeId = new Map((await tx.taskType.findMany({ select: { id: true, code: true } })).map((type) => [type.code, type.id]));
  const setId = new Map((await tx.milestoneSet.findMany({ select: { id: true, name: true } })).map((set) => [set.name, set.id]));
  const requirements = (row: RuleRow | TimeRow) => [
    ...row.requiredArrival.map((code) => ({ part: "ARRIVAL_PART" as const, qualificationId: qualifications.get(code)! })),
    ...row.requiredDeparture.map((code) => ({ part: "DEPARTURE_PART" as const, qualificationId: qualifications.get(code)! })),
  ];

  const keptRules = after.rules.flatMap((rule) => rule.id ?? []);
  await tx.taskRule.deleteMany({ where: { id: { in: before.rules.map((rule) => rule.id!).filter((id) => !keptRules.includes(id)) } } });
  for (const { row, old } of changed("rules")) {
    const parts = partsOf(row.parts);
    const all = isForAll(row);
    const airlines = [
      ...(all ? [] : row.airlines.map((code) => ({ airlineId: airlineId.get(code)!, excluded: false }))),
      ...row.except.map((code) => ({ airlineId: airlineId.get(code)!, excluded: true })),
    ];
    const data = {
      order: row.order,
      name: row.name,
      active: row.active,
      allAirlines: all,
      character: row.character,
      stand: row.stand,
      missingQualificationId: row.missing ? qualifications.get(row.missing)! : null,
      taskTypeId: taskTypeId.get(row.taskType)!,
      count: row.count,
      isPrimary: row.isPrimary,
      arrivalPart: parts.arrival,
      departurePart: parts.departure,
      milestoneSetId: setId.get(row.set)!,
      ...paramsOf(row),
      note: row.note,
    };
    if (old) {
      await tx.taskRule.update({
        where: { id: old.id },
        data: { ...data, airlines: { deleteMany: {}, create: airlines }, requirements: { deleteMany: {}, create: requirements(row) } },
      });
    } else await tx.taskRule.create({ data: { ...data, airlines: { create: airlines }, requirements: { create: requirements(row) } } });
  }

  // The sheets have no segments: a row keeps its own, a new one takes over those
  // of the airline's task type, and Ryanair's start with the ones known
  // (docs/spec/feladat-idovonal.md, "Ryanair induló sablonja").
  const segments = new Map((await tx.airlineTime.findMany({ select: { airlineId: true, taskTypeId: true, segments: true } })).map((r) => [`${r.airlineId}|${r.taskTypeId}`, r.segments]));
  const keptTimes = after.times.flatMap((time) => time.id ?? []);
  await tx.airlineTime.deleteMany({ where: { id: { in: before.times.map((time) => time.id!).filter((id) => !keptTimes.includes(id)) } } });
  for (const { row, old } of changed("times")) {
    const ids = { airlineId: airlineId.get(row.airline)!, taskTypeId: taskTypeId.get(row.taskType)! };
    const data = { ...ids, character: row.character, milestoneSetId: row.set ? setId.get(row.set)! : null, ...paramsOf(row), note: row.note };
    if (old) await tx.airlineTime.update({ where: { id: old.id }, data: { ...data, requirements: { deleteMany: {}, create: requirements(row) } } });
    else {
      const rule = after.rules.find((r) => r.active && r.taskType === row.taskType && (isForAll(r) ? !r.except.includes(row.airline) : r.airlines.includes(row.airline)));
      const starter = starterSource(starterSegments(row.airline, partsOf(rule?.parts ?? "BOTH")));
      const taken = segments.get(`${ids.airlineId}|${ids.taskTypeId}`) ?? (starter.length > 0 ? starter : null);
      await tx.airlineTime.create({
        data: { ...data, segments: taken ? (taken as unknown as Prisma.InputJsonValue) : Prisma.DbNull, requirements: { create: requirements(row) } },
      });
    }
  }
  await tx.milestoneSet.deleteMany({ where: { name: { in: [...oldSets.keys()].filter((name) => !sets.has(name)) } } });
}

export interface SetupOutcome {
  /** With any, nothing was written. */
  errors: Problem[];
  warnings: Problem[];
  changes: SheetChange[];
  /** The flights re-evaluated after writing. */
  flights: number;
}

interface Edit {
  after: Setup;
  rowOf?: ReadonlyMap<object, number>;
  /** A change the sheets do not have, written with the rest. */
  also?: () => Promise<void>;
}

/**
 * One change at a time: checked as a whole on what is set now, then written,
 * then the flights nobody has started follow it. A problem that was there
 * before does not stop an edit by hand, only a file.
 */
export async function changeSetup(edit: (loaded: LoadedSetup, tx: Db) => Edit | Promise<Edit>, { write, whole }: { write: boolean; whole: boolean }): Promise<SetupOutcome> {
  let written = false;
  const outcome = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('rule-setup'))`;
      const loaded = await loadSetup(tx);
      const { after, rowOf, also } = await edit(loaded, tx);
      const codes = new Set(loaded.qualifications.keys());
      const { errors, warnings } = checkSetup(after, codes, rowOf);
      const known = new Set(whole ? [] : checkSetup(loaded.setup, codes).errors.map((p) => `${p.sheet}|${p.message}`));
      const found = errors.filter((p) => !known.has(`${p.sheet}|${p.message}`));
      const changes = changesOf(loaded.setup, after);
      written = write && found.length === 0 && (changes.length > 0 || !!also);
      if (written && changes.length > 0) await writeSetup(tx, loaded, after);
      if (written) await also?.();
      return { errors: found, warnings, changes, flights: 0 };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
  if (written) outcome.flights = await reevaluateUpcoming();
  return outcome;
}

/** A workbook over what is set now; without `write` it only tells what it would change. */
export async function importSetup(read: SheetsRead, write: boolean): Promise<SetupOutcome> {
  if (read.problems.length > 0) return { errors: read.problems, warnings: [], changes: [], flights: 0 };
  return changeSetup(({ setup, usedRules }) => ({ after: mergeSetup(setup, read.setup, usedRules), rowOf: read.rowOf }), { write, whole: true });
}

/** An edit by hand on the admin pages. */
export async function editSetup(edit: (loaded: LoadedSetup) => Setup): Promise<SetupOutcome> {
  return changeSetup((loaded) => ({ after: edit(loaded) }), { write: true, whole: false });
}

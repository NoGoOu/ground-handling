import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { evaluateFlight, isFor, isHandled, partsOf, type TaskRuleDef } from "@/lib/task-rules/evaluate";
import type { TemplateParts } from "@/lib/turnaround";
import { templateStructureError } from "@/lib/validation/template";
import { COLUMNS, keyOf, readRow, SHEET_KEYS, type Cell, type RuleRow, type SetRow, type Setup, type SheetKey } from "./columns";

// Reading the sheets, putting them over what is set now, and checking the
// whole (docs/tervek/feladat-szabalyok.md, "Beolvasás Excelből"). Pure.

const t = messages.ruleSheets;
const e = t.errors;

export interface Problem {
  /** Null when it is about the file. */
  sheet: SheetKey | null;
  /** The row in the workbook, the header being 1; null when it is not from there. */
  row: number | null;
  message: string;
}

export function problemText({ sheet, row, message }: Problem): string {
  if (sheet === null) return message;
  const values = { sheet: t.sheets[sheet], row: row ?? 0, message };
  return fmt(row === null ? t.problemNoRow : t.problem, values);
}

const cellText = (cell: Cell | undefined) => (cell === null || cell === undefined ? "" : String(cell).trim());
const fold = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** What a workbook holds; a sheet without rows is missing. */
export interface SheetsRead {
  setup: Partial<Setup>;
  problems: Problem[];
  /** The workbook row of each row read. */
  rowOf: Map<object, number>;
}

export function readSheets(sheets: readonly { name: string; rows: readonly (readonly Cell[])[] }[]): SheetsRead {
  const setup: Record<string, object[]> = {};
  const problems: Problem[] = [];
  const rowOf = new Map<object, number>();
  let found = false;
  for (const sheet of SHEET_KEYS) {
    const grid = sheets.find((s) => fold(s.name) === fold(t.sheets[sheet]))?.rows;
    if (!grid) continue;
    found = true;
    const header = (grid[0] ?? []).map((cell) => fold(cellText(cell)));
    const at = new Map(COLUMNS[sheet].map((c) => [c.key, header.indexOf(fold(c.header))]));
    const body = grid
      .map((cells, i) => ({ cells, row: i + 1 }))
      .slice(1)
      .filter(({ cells }) => cells.some((cell) => cellText(cell) !== "") && !cellText(cells[0]).toUpperCase().startsWith(t.sample));
    if (body.length === 0) continue;
    const missing = COLUMNS[sheet].filter((c) => !c.info && at.get(c.key) === -1);
    if (missing.length > 0) {
      problems.push(...missing.map((c) => ({ sheet, row: 1, message: fmt(e.column, { column: c.header }) })));
      continue;
    }
    for (const { cells, row } of body) {
      const read = readRow(sheet, (column) => cellText(cells[at.get(column.key)!]));
      if ("errors" in read) problems.push(...read.errors.map(({ message }) => ({ sheet, row, message })));
      else {
        rowOf.set(read.row, row);
        (setup[sheet] ??= []).push(read.row);
      }
    }
  }
  if (!found) problems.push({ sheet: null, row: null, message: e.noSheet });
  return { setup: setup as Partial<Setup>, problems, rowOf };
}

/**
 * The setup after the workbook: the rules and the times are whole lists, a
 * milestone set in it replaces the one of its name; of the other sheets the
 * rows come over the ones there are. A rule left out that tasks still have is
 * only switched off.
 */
export function mergeSetup(current: Setup, read: Partial<Setup>, usedRules: ReadonlySet<string> = new Set()): Setup {
  const over = <T>(old: readonly T[], rows: readonly T[] | undefined, key: (row: T) => string) => {
    if (!rows) return [...old];
    const keys = new Set(rows.map(key));
    return [...old.filter((row) => !keys.has(key(row))), ...rows];
  };
  /** The rows keep the ids of the ones they replace. */
  const known = <K extends "airlines" | "rules" | "times">(sheet: K, rows: Setup[K] | undefined) => {
    const ids = new Map((current[sheet] as { id?: string }[]).map((row) => [keyOf(sheet, row), row.id]));
    for (const row of rows ?? []) row.id = ids.get(keyOf(sheet, row));
    return rows;
  };
  const rules = known("rules", read.rules);
  const names = new Set(rules?.map((rule) => rule.name));
  return {
    airlines: over(current.airlines, known("airlines", read.airlines), (r) => r.code),
    rules: rules
      ? [...rules, ...current.rules.filter((rule) => !names.has(rule.name) && usedRules.has(rule.name)).map((rule) => ({ ...rule, active: false }))]
      : current.rules,
    times: known("times", read.times) ?? current.times,
    stands: over(current.stands, read.stands, (r) => r.code),
    aircraftTypes: over(current.aircraftTypes, read.aircraftTypes, (r) => r.code),
    taskTypes: over(current.taskTypes, read.taskTypes, (r) => r.code),
    sets: over(current.sets, read.sets, (r) => r.set),
  };
}

export function setsByName(rows: readonly SetRow[]): Map<string, SetRow[]> {
  const sets = new Map<string, SetRow[]>();
  for (const row of rows) sets.set(row.set, [...(sets.get(row.set) ?? []), row]);
  for (const items of sets.values()) items.sort((a, b) => a.order - b.order);
  return sets;
}

const partsOfSet = (items: readonly SetRow[]): TemplateParts => ({
  arrival: items.some((i) => i.part === "ARRIVAL_PART"),
  departure: items.some((i) => i.part === "DEPARTURE_PART"),
});
const sameParts = (a: TemplateParts, b: TemplateParts) => a.arrival === b.arrival && a.departure === b.departure;

export const isForAll = (rule: Pick<RuleRow, "airlines">) => rule.airlines.includes(t.allAirlines);

/** As the evaluation takes it, with codes for ids. */
function toRuleDef(rule: RuleRow): TaskRuleDef {
  return {
    id: rule.name,
    order: rule.order,
    active: rule.active,
    allAirlines: isForAll(rule),
    airlineIds: rule.airlines,
    excludedAirlineIds: rule.except,
    character: rule.character,
    stand: rule.stand,
    missingQualificationId: rule.missing,
    taskTypeId: rule.taskType,
    count: rule.count,
    isPrimary: rule.isPrimary,
    parts: partsOf(rule.parts),
    milestoneSetId: rule.set,
    params: rule,
    requirements: { ARRIVAL_PART: rule.requiredArrival, DEPARTURE_PART: rule.requiredDeparture },
  };
}

/** Checks the whole setup; with an error nothing may be written, a warning is only told. */
export function checkSetup(setup: Setup, qualifications: ReadonlySet<string>, rowOf: ReadonlyMap<object, number> = new Map()): { errors: Problem[]; warnings: Problem[] } {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const problem = (sheet: SheetKey, row: object, message: string): Problem => ({ sheet, row: rowOf.get(row) ?? null, message });
  /** A row from elsewhere than the workbook has to be named. */
  const add = (sheet: SheetKey, row: object, message: string) => errors.push(problem(sheet, row, rowOf.has(row) ? message : `${keyOf(sheet, row)}: ${message}`));

  for (const sheet of SHEET_KEYS) {
    const seen = new Set<string>();
    for (const row of setup[sheet]) {
      const key = keyOf(sheet, row);
      if (seen.has(key)) errors.push(problem(sheet, row, fmt(e.duplicate, { name: key })));
      seen.add(key);
    }
  }
  const names = new Set<string>();
  for (const type of setup.taskTypes) {
    if (names.has(type.name)) errors.push(problem("taskTypes", type, fmt(e.duplicate, { name: type.name })));
    names.add(type.name);
  }

  const airlines = new Set(setup.airlines.map((a) => a.code));
  const taskTypes = new Set(setup.taskTypes.map((type) => type.code));
  const sets = setsByName(setup.sets);
  const known = (sheet: SheetKey, row: object, list: readonly string[], all: ReadonlySet<string>, message: string) => {
    for (const code of list) if (!all.has(code)) add(sheet, row, fmt(message, { code, name: code }));
  };

  for (const [name, items] of sets) {
    const orders = items.map((i) => i.order);
    const twice = items.find((item, i) => orders.indexOf(item.order) !== i);
    if (twice) add("sets", twice, fmt(e.duplicateOrder, { order: twice.order }));
    const wrong = templateStructureError(items, partsOfSet(items));
    if (wrong) errors.push(problem("sets", items[0], fmt(e.set, { set: name, problem: wrong })));
  }

  const orders = new Set<number>();
  for (const rule of setup.rules) {
    if (rule.active && orders.has(rule.order)) add("rules", rule, fmt(e.duplicateOrder, { order: rule.order }));
    if (rule.active) orders.add(rule.order);
    if (!isForAll(rule)) known("rules", rule, rule.airlines, airlines, e.unknownAirline);
    if (!isForAll(rule) && rule.except.length > 0) add("rules", rule, e.exceptWithoutAll);
    known("rules", rule, rule.except, airlines, e.unknownAirline);
    known("rules", rule, [rule.taskType], taskTypes, e.unknownTaskType);
    known("rules", rule, [...(rule.missing ? [rule.missing] : []), ...rule.requiredArrival, ...rule.requiredDeparture], qualifications, e.unknownQualification);
    const items = sets.get(rule.set);
    if (!items) add("rules", rule, fmt(e.unknownSet, { name: rule.set }));
    else if (!sameParts(partsOfSet(items), partsOf(rule.parts))) add("rules", rule, fmt(e.ruleParts, { set: rule.set }));
  }

  const defs = setup.rules.map(toRuleDef);
  for (const time of setup.times) {
    known("times", time, [time.airline], airlines, e.unknownAirline);
    known("times", time, [time.taskType], taskTypes, e.unknownTaskType);
    known("times", time, [...time.requiredArrival, ...time.requiredDeparture], qualifications, e.unknownQualification);
    if (time.set === null) continue;
    const items = sets.get(time.set);
    if (!items) add("times", time, fmt(e.unknownSet, { name: time.set }));
    const other = items && defs.find((rule) => rule.active && rule.taskTypeId === time.taskType && isFor(rule, time.airline) && !sameParts(rule.parts, partsOfSet(items)));
    if (other) add("times", time, fmt(e.timeParts, { set: time.set, rule: other.id }));
  }

  // A primary task in every case an airline we handle can have.
  for (const airline of setup.airlines) {
    for (const cargo of airline.character === "MIXED" ? [false, true] : [airline.character === "CARGO"]) {
      if (!isHandled(airline.handling, cargo)) continue;
      const found = { noPrimary: [] as string[], noTask: [] as string[] };
      for (const bridge of [true, false]) {
        const { tasks, primaryFallback } = evaluateFlight(
          { airlineId: airline.code, cargo, bridge, parts: { arrival: true, departure: true }, handled: airline.handledParts },
          defs,
        );
        const kind = primaryFallback ? "noPrimary" : tasks.length === 0 ? "noTask" : null;
        if (kind) found[kind].push(bridge ? t.cases.bridge : t.cases.noBridge);
      }
      for (const kind of ["noPrimary", "noTask"] as const) {
        const where = found[kind];
        if (where.length === 0) continue;
        const text = [cargo ? t.cases.cargo : t.cases.pax, ...(where.length === 1 ? where : [])].join(", ");
        (kind === "noPrimary" ? errors : warnings).push(problem("airlines", airline, fmt(e[kind], { code: airline.code, case: text })));
      }
    }
  }
  return { errors, warnings };
}

export interface SheetChange {
  sheet: SheetKey;
  added: string[];
  changed: string[];
  removed: string[];
  /** Rules switched off; among the changed ones too. */
  off: string[];
}

/** What a row says, to tell whether two are the same. */
export const contentOf = (sheet: SheetKey, row: object) =>
  JSON.stringify(COLUMNS[sheet].filter((c) => !c.info).map((c) => (row as Record<string, unknown>)[c.key]));

/** What a setup changes on another, by sheet; milestone sets count as one each. */
export function changesOf(before: Setup, after: Setup): SheetChange[] {
  const rowsOf = (setup: Setup, sheet: SheetKey): Map<string, string> => {
    if (sheet !== "sets") return new Map(setup[sheet].map((row) => [keyOf(sheet, row), contentOf(sheet, row)]));
    return new Map([...setsByName(setup.sets)].map(([name, items]) => [name, JSON.stringify(items.map((item) => contentOf("sets", item)))]));
  };
  const active = new Set(before.rules.filter((rule) => rule.active).map((rule) => rule.name));
  return SHEET_KEYS.flatMap((sheet) => {
    const [old, now] = [rowsOf(before, sheet), rowsOf(after, sheet)];
    const change = {
      sheet,
      added: [...now.keys()].filter((key) => !old.has(key)),
      changed: [...now].filter(([key, value]) => old.has(key) && old.get(key) !== value).map(([key]) => key),
      removed: [...old.keys()].filter((key) => !now.has(key)),
      off: sheet === "rules" ? after.rules.filter((rule) => !rule.active && active.has(rule.name)).map((rule) => rule.name) : [],
    };
    return change.added.length + change.changed.length + change.removed.length > 0 ? [change] : [];
  });
}

export type EditableSheet = Exclude<SheetKey, "taskTypes" | "sets">;

/** What tells a row apart in the admin's links: its id, or its code. */
export const refOf = (sheet: EditableSheet, row: object) => (row as { id?: string }).id ?? keyOf(sheet, row);

/**
 * A row put in the place of another, or as a new one without `old`; a null
 * row only takes the old one away. With an order already taken a rule goes
 * before the one that has it. An airline's new code is followed everywhere.
 */
export function replaceRow<K extends EditableSheet>(setup: Setup, sheet: K, old: Setup[K][number] | null, row: Setup[K][number] | null): Setup {
  const rest = (setup[sheet] as object[]).filter((r) => r !== old);
  const placed = row && { ...row, id: (old as { id?: string } | null)?.id };
  if (sheet === "rules" && placed) {
    const { order } = placed as RuleRow;
    const others = rest as RuleRow[];
    const taken = others.some((r) => r.order === order);
    return { ...setup, rules: [...others.map((r) => (taken && r.order >= order ? { ...r, order: r.order + 1 } : r)), placed as RuleRow] };
  }
  const next = { ...setup, [sheet]: placed ? [...rest, placed] : rest };
  if (sheet === "airlines" && old && row) {
    const [from, to] = [keyOf(sheet, old), keyOf(sheet, row)];
    const follow = (code: string) => (code === from ? to : code);
    next.rules = setup.rules.map((r) => ({ ...r, airlines: r.airlines.map(follow), except: r.except.map(follow) }));
    next.times = setup.times.map((r) => ({ ...r, airline: follow(r.airline) }));
  }
  return next;
}

/** A milestone set as a whole, renumbered in its order; a new name is followed everywhere. */
export function replaceSet(setup: Setup, oldName: string | null, rows: readonly SetRow[]): Setup {
  const sorted = [...rows].sort((a, b) => a.order - b.order).map((row, i) => ({ ...row, order: i + 1 }));
  const name = sorted[0]?.set;
  const follow = <T extends { set: string | null }>(row: T): T => (name !== undefined && row.set === oldName ? { ...row, set: name } : row);
  return {
    ...setup,
    rules: setup.rules.map(follow),
    times: setup.times.map(follow),
    sets: [...setup.sets.filter((row) => row.set !== oldName), ...sorted],
  };
}

import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import type { AirlineCharacter, FlightCharacter, HandledParts, Handling, StandCondition } from "@/lib/task-rules/evaluate";
import { MAX_TEMPLATE_MINUTES, type Anchor, type Part, type TemplateParams } from "@/lib/turnaround";

// The sheets of the airline workbook (docs/tervek/feladat-szabalyok.md,
// "Beolvasás Excelből"): their columns, how a cell is read and written. The
// admin forms are made of the same columns, so the two take the same. Pure.

const t = messages.ruleSheets;
const h = t.headers;

export interface AirlineRow {
  /** Of the row in the database; a file has none, there the code tells. */
  id?: string;
  code: string;
  name: string;
  handling: Handling;
  character: AirlineCharacter;
  handledParts: HandledParts;
  note: string | null;
}

export type NullableParams = { [K in keyof TemplateParams]: number | null };

export interface RuleRow extends TemplateParams {
  /** Of the row in the database; a file has none, there the name tells. */
  id?: string;
  order: number;
  name: string;
  active: boolean;
  /** "*", or codes. */
  airlines: string[];
  except: string[];
  character: FlightCharacter;
  stand: StandCondition;
  missing: string | null;
  taskType: string;
  count: number;
  isPrimary: boolean;
  parts: HandledParts;
  set: string;
  requiredArrival: string[];
  requiredDeparture: string[];
  note: string | null;
}

export interface TimeRow extends NullableParams {
  id?: string;
  airline: string;
  taskType: string;
  character: FlightCharacter;
  set: string | null;
  requiredArrival: string[];
  requiredDeparture: string[];
  note: string | null;
}

export interface StandRow {
  code: string;
  bridge: boolean | null;
  note: string | null;
}

export interface AircraftTypeRow {
  code: string;
  cargo: boolean | null;
  note: string | null;
}

export interface TaskTypeRow {
  code: string;
  name: string;
}

export interface SetRow {
  set: string;
  order: number;
  code: string;
  name: string;
  anchor: Anchor;
  offsetMinutes: number;
  required: boolean;
  part: Part;
}

export interface Setup {
  airlines: AirlineRow[];
  rules: RuleRow[];
  times: TimeRow[];
  stands: StandRow[];
  aircraftTypes: AircraftTypeRow[];
  taskTypes: TaskTypeRow[];
  sets: SetRow[];
}

export type SheetKey = keyof Setup;
/** In the order of the workbook. */
export const SHEET_KEYS = ["airlines", "rules", "times", "stands", "aircraftTypes", "taskTypes", "sets"] as const satisfies readonly SheetKey[];

export type Cell = string | number | boolean | null;
export type Read = { value: unknown } | { error: string };

export interface Column {
  key: string;
  header: string;
  /** Shown to help filling in; never read. */
  info?: boolean;
  read(text: string): Read;
  write(value: unknown): Cell;
  /** How the form asks for it. */
  field: { kind: "text" | "number" } | { kind: "choice"; options: readonly { value: string; label: string }[] } | { kind: "lookup"; sheet: "airlines" | "taskTypes" | "sets" };
  hint?: string;
  required: boolean;
}

const fold = (text: string) => text.trim().toLowerCase();
const plain = (value: unknown) => (value ?? null) as Cell;

function text(key: string, header: string, { max = 100, required = true, check, upper = false }: { max?: number; required?: boolean; check?: [RegExp, string]; upper?: boolean } = {}): Column {
  return {
    key,
    header,
    required,
    field: { kind: "text" },
    write: plain,
    read: (raw) => {
      const value = upper ? raw.replace(/\s+/g, "").toUpperCase() : raw.trim();
      if (!value) return required ? { error: fmt(t.errors.required, { column: header }) } : { value: null };
      if (value.length > max) return { error: fmt(t.errors.text, { column: header, max }) };
      if (check && !check[0].test(value)) return { error: fmt(check[1], { column: header }) };
      return { value };
    },
  };
}

function lookup(key: string, header: string, sheet: "airlines" | "taskTypes" | "sets", required = true): Column {
  return { ...text(key, header, { required, upper: sheet !== "sets" }), field: { kind: "lookup", sheet } };
}

function number(key: string, header: string, min: number, max: number, fallback?: number | null): Column {
  return {
    key,
    header,
    required: fallback === undefined,
    field: { kind: "number" },
    write: plain,
    read: (raw) => {
      const value = raw.trim().replace("−", "-");
      if (!value) return fallback === undefined ? { error: fmt(t.errors.required, { column: header }) } : { value: fallback };
      const n = Number(value);
      return Number.isInteger(n) && n >= min && n <= max ? { value: n } : { error: fmt(t.errors.number, { column: header, min, max }) };
    },
  };
}

/** One of the labels; an empty cell is the fallback, or an error without one. */
function choice<T>(key: string, header: string, values: readonly (readonly [T, string])[], fallback?: T): Column {
  const labels = values.map(([, label]) => label);
  return {
    key,
    header,
    required: fallback === undefined,
    field: { kind: "choice", options: [...(fallback === null ? [{ value: "", label: "–" }] : []), ...labels.map((label) => ({ value: label, label }))] },
    write: (value) => values.find(([v]) => v === value)?.[1] ?? null,
    read: (raw) => {
      if (!raw.trim()) return fallback === undefined ? { error: fmt(t.errors.required, { column: header }) } : { value: fallback };
      const found = values.find(([, label]) => fold(label) === fold(raw));
      return found ? { value: found[0] } : { error: fmt(t.errors.choice, { column: header, values: labels.join(", ") }) };
    },
  };
}

const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][];
const yesNo = (key: string, header: string, fallback?: boolean | null) =>
  choice<boolean | null>(key, header, [[true, t.values.yesNo.yes], [false, t.values.yesNo.no]], fallback);

function codes(key: string, header: string, hint: string = t.codesHint, required = false): Column {
  return {
    key,
    header,
    hint,
    required,
    field: { kind: "text" },
    write: (value) => (value as string[]).join(", ") || null,
    read: (raw) => {
      const value = [...new Set(raw.split(/[,;\s]+/).filter(Boolean).map((code) => code.toUpperCase()))];
      return value.length === 0 && required ? { error: fmt(t.errors.required, { column: header }) } : { value };
    },
  };
}

const info = (key: string, header: string): Column => ({ key, header, info: true, required: false, field: { kind: "text" }, write: plain, read: () => ({ value: null }) });

const note = text("note", h.note, { max: 500, required: false });
const minutes = (key: keyof TemplateParams, fallback?: null) => number(key, h[key], 0, MAX_TEMPLATE_MINUTES, fallback);
export const AIRLINE_CODE = /^([A-Z0-9]{2}|[A-Z]{3})$/;

/** The columns of each sheet, in the order of the template (docs/sablonok/legitarsasag-feladatok.xlsx). */
export const COLUMNS: Record<SheetKey, readonly Column[]> = {
  airlines: [
    text("code", h.airlineCode, { upper: true, check: [AIRLINE_CODE, t.errors.airlineCode] }),
    text("name", h.name),
    info("flights", h.flights),
    choice("handling", h.handling, entries(t.values.handling), "NO"),
    choice("character", h.character, entries(t.values.airlineCharacter), "PAX"),
    choice("handledParts", h.handledParts, entries(t.values.parts), "BOTH"),
    info("types", h.types),
    note,
  ],
  rules: [
    number("order", h.order, 1, 100_000),
    text("name", h.name),
    yesNo("active", h.active, true),
    codes("airlines", h.airlines, t.airlinesHint, true),
    codes("except", h.except),
    choice("character", h.character, entries(t.values.flightCharacter), "ANY"),
    choice("stand", h.stand, entries(t.values.stand), "ANY"),
    text("missing", h.missing, { required: false, upper: true }),
    lookup("taskType", h.taskType, "taskTypes"),
    number("count", h.count, 1, 9, 1),
    yesNo("isPrimary", h.isPrimary, false),
    choice("parts", h.parts, entries(t.values.parts), "BOTH"),
    lookup("set", h.set, "sets"),
    minutes("minTurnaroundMinutes"),
    minutes("beforeArrivalMinutes"),
    minutes("afterDepartureMinutes"),
    minutes("beforeDepartureMinutes"),
    minutes("minBreakMinutes"),
    codes("requiredArrival", h.requiredArrival),
    codes("requiredDeparture", h.requiredDeparture),
    note,
    minutes("afterArrivalMinutes"),
  ],
  times: [
    lookup("airline", h.timeAirline, "airlines"),
    lookup("taskType", h.taskType, "taskTypes"),
    lookup("set", h.set, "sets", false),
    minutes("minTurnaroundMinutes", null),
    minutes("beforeArrivalMinutes", null),
    minutes("afterDepartureMinutes", null),
    minutes("beforeDepartureMinutes", null),
    minutes("minBreakMinutes", null),
    codes("requiredArrival", h.requiredArrival),
    codes("requiredDeparture", h.requiredDeparture),
    info("flights", h.flights),
    note,
    choice("character", h.character, entries(t.values.flightCharacter), "ANY"),
    minutes("afterArrivalMinutes", null),
  ],
  stands: [text("code", h.stand, { max: 10, upper: true }), yesNo("bridge", h.bridge, null), info("flights", h.flights), info("airlines", h.standAirlines), note],
  aircraftTypes: [
    text("code", h.aircraftType, { max: 10, upper: true }),
    yesNo("cargo", h.cargo, null),
    info("flights", h.flights),
    info("airlines", h.typeAirlines),
    note,
  ],
  taskTypes: [text("code", h.airlineCode, { upper: true, check: [/^[A-Z0-9]{2,8}$/, t.errors.taskTypeCode] }), text("name", h.name, { max: 60 })],
  sets: [
    text("set", h.setName),
    number("order", h.order, 1, 1000),
    text("code", h.airlineCode, { upper: true, check: [/^[A-Z0-9_]{2,40}$/, t.errors.milestoneCode] }),
    text("name", h.name),
    choice("anchor", h.anchor, entries(t.values.anchor)),
    number("offsetMinutes", h.offsetMinutes, -MAX_TEMPLATE_MINUTES, MAX_TEMPLATE_MINUTES),
    yesNo("required", h.required),
    choice("part", h.part, entries(t.values.part)),
  ],
};

/** What tells a row from the others of its sheet, readable. */
export const KEY_OF: { [K in SheetKey]: (row: Setup[K][number]) => string } = {
  airlines: (r) => r.code,
  rules: (r) => r.name,
  times: (r) => `${r.airline} · ${r.taskType} · ${t.values.flightCharacter[r.character]}`,
  stands: (r) => r.code,
  aircraftTypes: (r) => r.code,
  taskTypes: (r) => r.code,
  sets: (r) => `${r.set} · ${r.code}`,
};

export const keyOf = (sheet: SheetKey, row: unknown) => (KEY_OF[sheet] as (row: unknown) => string)(row);

/** A row as its cells, by column. */
export function cellsOf(sheet: SheetKey, row: object, extra: Record<string, Cell> = {}): Record<string, Cell> {
  return Object.fromEntries(COLUMNS[sheet].map((c) => [c.key, c.info ? (extra[c.key] ?? null) : c.write((row as Record<string, unknown>)[c.key])]));
}

/** Reads one row by column; every problem of it at once. */
export function readRow<K extends SheetKey>(sheet: K, cell: (column: Column) => string): { row: Setup[K][number] } | { errors: { column: string; message: string }[] } {
  const row: Record<string, unknown> = {};
  const errors: { column: string; message: string }[] = [];
  for (const column of COLUMNS[sheet]) {
    if (column.info) continue;
    const read = column.read(cell(column));
    if ("error" in read) errors.push({ column: column.key, message: read.error });
    else row[column.key] = read.value;
  }
  return errors.length > 0 ? { errors } : { row: row as unknown as Setup[K][number] };
}

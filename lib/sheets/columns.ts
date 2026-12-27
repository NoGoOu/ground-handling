import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";

// The kinds of columns a workbook or a form made of its columns may have: how
// a cell is read and written (docs/tervek/feladat-szabalyok.md, "Beolvasás
// Excelből"; docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). Pure.

const t = messages.ruleSheets;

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
export const plain = (value: unknown) => (value ?? null) as Cell;

export function text(key: string, header: string, { max = 100, required = true, check, upper = false }: { max?: number; required?: boolean; check?: [RegExp, string]; upper?: boolean } = {}): Column {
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

export function number(key: string, header: string, min: number, max: number, fallback?: number | null): Column {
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
export function choice<T>(key: string, header: string, values: readonly (readonly [T, string])[], fallback?: T): Column {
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

export const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][];
export const yesNo = (key: string, header: string, fallback?: boolean | null) =>
  choice<boolean | null>(key, header, [[true, t.values.yesNo.yes], [false, t.values.yesNo.no]], fallback);

export const info = (key: string, header: string): Column => ({ key, header, info: true, required: false, field: { kind: "text" }, write: plain, read: () => ({ value: null }) });


export interface ColumnError {
  column: string;
  message: string;
}

/** Reads one row by column; every problem of it at once. */
export function readColumns<T extends object>(columns: readonly Column[], cell: (column: Column) => string): { row: T } | { errors: ColumnError[] } {
  const row: Record<string, unknown> = {};
  const errors: ColumnError[] = [];
  for (const column of columns) {
    if (column.info) continue;
    const read = column.read(cell(column));
    if ("error" in read) errors.push({ column: column.key, message: read.error });
    else row[column.key] = read.value;
  }
  return errors.length > 0 ? { errors } : { row: row as T };
}

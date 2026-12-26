import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES } from "@/lib/demo-template";
import { cellsOf, COLUMNS, type Setup, type SheetKey } from "@/lib/rule-sheets/columns";
import { setsByName } from "@/lib/rule-sheets/setup";

// What the admin forms of the rules show (docs/tervek/feladat-szabalyok.md).

export const valuesOf = (sheet: SheetKey, row: object): Record<string, string> =>
  Object.fromEntries(Object.entries(cellsOf(sheet, row)).map(([key, cell]) => [key, cell === null ? "" : String(cell)]));

/** A new row: what an empty cell means, and for a rule the default times, last in order. */
export function newValues(sheet: SheetKey, setup: Setup): Record<string, string> {
  const row: Record<string, unknown> = {};
  for (const column of COLUMNS[sheet]) {
    const read = column.read("");
    row[column.key] = "value" in read ? read.value : column.field.kind === "text" && column.hint ? [] : null;
  }
  if (sheet === "rules") Object.assign(row, DEFAULT_TEMPLATE_PARAMS, { order: Math.max(0, ...setup.rules.map((rule) => rule.order)) + 10 });
  return valuesOf(sheet, row);
}

export function lookupsOf(setup: Setup) {
  const option = (code: string, name: string) => ({ value: code, label: `${code} – ${name}` });
  return {
    airlines: setup.airlines.map((a) => option(a.code, a.name)),
    taskTypes: setup.taskTypes.map((type) => option(type.code, type.name)),
    sets: [...setsByName(setup.sets).keys()].map((name) => ({ value: name, label: name })),
  };
}

const EMPTY_ROWS = 4;

/** The milestones of a set, or the default ones for a new set, and empty rows after them. */
export function setRows(setup: Setup, name: string | null): Record<string, string>[] {
  const items = name === null ? DEMO_MILESTONES.map((m) => ({ set: "", ...m })) : (setsByName(setup.sets).get(name) ?? []);
  const last = items.at(-1)?.order ?? 0;
  return [...items.map((item) => valuesOf("sets", item)), ...Array.from({ length: EMPTY_ROWS }, (_, i) => ({ order: String(last + i + 1), offsetMinutes: "0" }))];
}

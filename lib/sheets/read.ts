import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { readColumns, type Cell, type Column } from "./columns";

// Reading the sheets of a filled workbook, row by row. Pure.

const t = messages.ruleSheets;

export interface SheetGrid {
  name: string;
  rows: readonly (readonly Cell[])[];
}

export interface TableProblem<K extends string> {
  /** Null when it is about the file. */
  sheet: K | null;
  /** The row in the workbook, the header being 1; null when it is not from there. */
  row: number | null;
  message: string;
}

export interface TablesRead<K extends string> {
  /** A sheet without rows is missing. */
  rows: Partial<Record<K, object[]>>;
  problems: TableProblem<K>[];
  /** The workbook row of each row read. */
  rowOf: Map<object, number>;
}

const cellText = (cell: Cell | undefined) => (cell === null || cell === undefined ? "" : String(cell).trim());
const fold = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** Takes the sheets by name and the columns by header; the sample rows are left out. */
export function readTables<K extends string>(
  tables: readonly { key: K; name: string; columns: readonly Column[] }[],
  sheets: readonly SheetGrid[],
): TablesRead<K> {
  const rows: Partial<Record<K, object[]>> = {};
  const problems: TableProblem<K>[] = [];
  const rowOf = new Map<object, number>();
  let found = false;
  for (const { key: sheet, name, columns } of tables) {
    const grid = sheets.find((s) => fold(s.name) === fold(name))?.rows;
    if (!grid) continue;
    found = true;
    const header = (grid[0] ?? []).map((cell) => fold(cellText(cell)));
    const at = new Map(columns.map((c) => [c.key, header.indexOf(fold(c.header))]));
    const body = grid
      .map((cells, i) => ({ cells, row: i + 1 }))
      .slice(1)
      .filter(({ cells }) => cells.some((cell) => cellText(cell) !== "") && !cellText(cells[0]).toUpperCase().startsWith(t.sample));
    if (body.length === 0) continue;
    const missing = columns.filter((c) => !c.info && at.get(c.key) === -1);
    if (missing.length > 0) {
      problems.push(...missing.map((c) => ({ sheet, row: 1, message: fmt(t.errors.column, { column: c.header }) })));
      continue;
    }
    for (const { cells, row } of body) {
      const read = readColumns<object>(columns, (column) => cellText(cells[at.get(column.key)!]));
      if ("errors" in read) problems.push(...read.errors.map(({ message }) => ({ sheet, row, message })));
      else {
        rowOf.set(read.row, row);
        (rows[sheet] ??= []).push(read.row);
      }
    }
  }
  if (!found) problems.push({ sheet: null, row: null, message: t.errors.noSheet });
  return { rows, problems, rowOf };
}

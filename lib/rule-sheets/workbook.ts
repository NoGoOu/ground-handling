import * as XLSX from "xlsx";
import { messages } from "@/lib/messages";
import { cellsOf, COLUMNS, keyOf, SHEET_KEYS, type Cell, type Setup, type SheetKey } from "./columns";
import { readSheets, type SheetsRead } from "./setup";

// The airline workbook as a file (docs/tervek/feladat-szabalyok.md,
// "Beolvasás Excelből").

const t = messages.ruleSheets;

export function readWorkbook(bytes: Uint8Array): SheetsRead {
  let sheets: { name: string; rows: Cell[][] }[];
  try {
    const workbook = XLSX.read(bytes, { type: "array", raw: true, dense: true });
    sheets = workbook.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json<Cell[]>(workbook.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }),
    }));
  } catch {
    return { setup: {}, problems: [{ sheet: null, row: null, message: t.errors.unreadable }], rowOf: new Map() };
  }
  return readSheets(sheets);
}

/** The columns that only inform, by sheet and the key of the row (from the Ikarus backup). */
export type SheetInfo = Partial<Record<SheetKey, Map<string, Record<string, Cell>>>>;

export function writeWorkbook(setup: Setup, info: SheetInfo = {}): Uint8Array {
  const workbook = XLSX.utils.book_new();
  const append = (name: string, rows: Cell[][], widths: number[]) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  };
  append(t.guide.title, t.guide.lines.map((line) => [line]), [120]);
  for (const key of SHEET_KEYS) {
    const columns = COLUMNS[key];
    const rows = setup[key].map((row) => {
      const cells = cellsOf(key, row, info[key]?.get(keyOf(key, row)));
      return columns.map((column) => cells[column.key]);
    });
    append(
      t.sheets[key],
      [columns.map((column) => column.header), ...rows],
      columns.map((column, i) => Math.min(40, Math.max(8, column.header.length, ...rows.map((row) => String(row[i] ?? "").length)) + 2)),
    );
  }
  return new Uint8Array(XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

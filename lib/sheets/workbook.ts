import * as XLSX from "xlsx";
import type { Cell } from "./columns";
import type { SheetGrid } from "./read";

/** The sheets of an Excel file with the cells as they are stored; null when it cannot be read as one. */
export function gridsOf(bytes: Uint8Array): SheetGrid[] | null {
  try {
    const workbook = XLSX.read(bytes, { type: "array", raw: true, dense: true });
    return workbook.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json<Cell[]>(workbook.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }),
    }));
  } catch {
    return null;
  }
}

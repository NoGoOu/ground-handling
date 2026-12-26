"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { editSetup, importSetup, type SetupOutcome } from "@/lib/data/rule-setup";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageAirlines } from "@/lib/permissions";
import { COLUMNS, readRow, type SetRow, type Setup } from "@/lib/rule-sheets/columns";
import { problemText, refOf, replaceRow, replaceSet, type EditableSheet, type SheetChange } from "@/lib/rule-sheets/setup";
import { readWorkbook } from "@/lib/rule-sheets/workbook";
import { getCurrentUser } from "@/lib/session";

// The task rules (docs/tervek/feladat-szabalyok.md, "Beolvasás Excelből"): by
// Excel file and by hand, both through the same checks.

const t = messages.ruleSheets;
const EDITABLE: readonly EditableSheet[] = ["airlines", "rules", "times", "stands", "aircraftTypes"];

export interface ImportState {
  errors: string[];
  warnings: string[];
  changes: SheetChange[];
  saved: boolean;
  flights: number;
}

const failed = (message: string): ImportState => ({ errors: [message], warnings: [], changes: [], saved: false, flights: 0 });

export async function importRules(_previous: ImportState | null, formData: FormData): Promise<ImportState> {
  const actor = await getCurrentUser();
  if (!actor || !canManageAirlines(actor)) return failed(messages.errors.forbidden);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return failed(t.errors.noFile);
  const write = formData.get("intent") === "save";
  const outcome = await importSetup(readWorkbook(new Uint8Array(await file.arrayBuffer())), write);
  const saved = write && outcome.errors.length === 0;
  if (saved) refresh();
  return { ...outcome, errors: outcome.errors.map(problemText), warnings: outcome.warnings.map(problemText), saved };
}

export interface RowState {
  /** What is wrong with the setup as a whole. */
  problems?: string[];
  /** By field. */
  errors?: Record<string, string>;
}

const listPage = (sheet: string) => (sheet === "airlines" ? "/admin/airlines" : `/admin/rules#${sheet}`);

function done(sheet: string, outcome: SetupOutcome): RowState {
  if (outcome.errors.length > 0) return { problems: outcome.errors.map(problemText) };
  redirect(listPage(sheet));
}

/** Saves a row of a sheet, in the place of the one `ref` names. */
export async function saveRow(sheet: EditableSheet, ref: string | null, _previous: RowState, formData: FormData): Promise<RowState> {
  const actor = await getCurrentUser();
  if (!actor || !canManageAirlines(actor)) return { problems: [messages.errors.forbidden] };
  if (!EDITABLE.includes(sheet)) return { problems: [messages.errors.invalidInput] };
  const read = readRow(sheet, (column) => String(formData.get(column.key) ?? ""));
  if ("errors" in read) return { errors: Object.fromEntries(read.errors.map(({ column, message }) => [column, message])) };
  let found = true;
  const outcome = await editSetup(({ setup }) => {
    const old = ref === null ? null : ((setup[sheet] as Setup[EditableSheet][number][]).find((row) => refOf(sheet, row) === ref) ?? null);
    found = ref === null || !!old;
    return found ? replaceRow(setup, sheet, old, read.row) : setup;
  });
  if (!found) return { problems: [messages.errors.notFound] };
  return done(sheet, outcome);
}

/** Saves a whole milestone set; a row without a code and a name is left out. */
export async function saveSet(name: string | null, _previous: RowState, formData: FormData): Promise<RowState> {
  const actor = await getCurrentUser();
  if (!actor || !canManageAirlines(actor)) return { problems: [messages.errors.forbidden] };
  const errors: Record<string, string> = {};
  const rows: SetRow[] = [];
  const value = (key: string, i: number) => String(formData.get(`${key}.${i}`) ?? "").trim();
  for (let i = 0; formData.has(`code.${i}`); i++) {
    if (!value("code", i) && !value("name", i)) continue;
    const read = readRow("sets", (column) => (column.key === "set" ? String(formData.get("set") ?? "") : value(column.key, i)));
    if ("row" in read) rows.push(read.row);
    else for (const { column, message } of read.errors) errors[column === "set" ? "set" : `${column}.${i}`] = message;
  }
  if (Object.keys(errors).length > 0) return { errors };
  if (rows.length === 0) return { problems: [messages.templateForm.errors.missingSystemMilestone] };
  let taken = false;
  const outcome = await editSetup(({ setup }) => {
    taken = rows[0].set !== name && setup.sets.some((row) => row.set === rows[0].set);
    return taken ? setup : replaceSet(setup, name, rows);
  });
  if (taken) return { errors: { set: fmt(t.errors.duplicate, { name: rows[0].set }) } };
  return done("sets", outcome);
}

/** Takes a row, or a whole milestone set, away; a rule that tasks have is only switched off. */
export async function deleteRow(sheet: Exclude<EditableSheet, "airlines"> | "sets", ref: string): Promise<ActionResult> {
  const result = await runAction(async () => {
    await actionUser(canManageAirlines);
    if (!(sheet in COLUMNS) || (sheet as string) === "airlines" || (sheet as string) === "taskTypes") throw new ActionError(messages.errors.invalidInput);
    const outcome = await editSetup(({ setup, usedRules }) => {
      if (sheet === "sets") return replaceSet(setup, ref, []);
      const old = (setup[sheet] as Setup[typeof sheet][number][]).find((row) => refOf(sheet, row) === ref);
      if (!old) return setup;
      const rule = sheet === "rules" ? setup.rules.find((row) => row === old) : undefined;
      return replaceRow(setup, sheet, old, rule && usedRules.has(rule.name) ? { ...rule, active: false } : null);
    });
    if (outcome.errors.length > 0) throw new ActionError(outcome.errors.map(problemText).join(" "));
  });
  if (result.ok) redirect(listPage(sheet));
  return result;
}

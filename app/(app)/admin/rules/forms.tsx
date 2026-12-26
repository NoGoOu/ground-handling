"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { ActionFeedback } from "@/components/action-feedback";
import { FormField } from "@/components/form-field";
import type { ActionResult } from "@/lib/action";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { COLUMNS, type Column } from "@/lib/rule-sheets/columns";
import type { EditableSheet } from "@/lib/rule-sheets/setup";
import type { ImportState, RowState } from "./actions";

const t = messages.ruleSheets;
const SHOWN = 50;

type Lookups = Record<"airlines" | "taskTypes" | "sets", { value: string; label: string }[]>;

/** Sends the form without emptying it: what was typed, and the chosen file, stay after an error. */
function submitKept(event: FormEvent<HTMLFormElement>, action: (formData: FormData) => void) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
  startTransition(() => action(formData));
}

function Lines({ title, lines, tone }: { title: string; lines: readonly string[]; tone: string }) {
  if (lines.length === 0) return null;
  return (
    <div role="status" className={`rounded-md px-3 py-2 text-sm ${tone}`}>
      <p className="font-medium">{fmt(title, { count: lines.length })}</p>
      <ul className="list-disc pl-5">
        {lines.slice(0, SHOWN).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      {lines.length > SHOWN && <p>{fmt(t.more, { count: lines.length - SHOWN })}</p>}
    </div>
  );
}

export function Problems({ errors, warnings }: { errors: readonly string[]; warnings: readonly string[] }) {
  return (
    <>
      <Lines title={t.problemsTitle} lines={errors} tone="bg-red-50 text-red-800" />
      <Lines title={t.warningsTitle} lines={warnings} tone="bg-orange-50 text-orange-800" />
    </>
  );
}

export function ExcelForm({ action }: { action: (state: ImportState | null, formData: FormData) => Promise<ImportState> }) {
  const [state, formAction, pending] = useActionState(action, null);
  const x = t.excel;
  return (
    <form onSubmit={(event) => submitKept(event, formAction)} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FormField label={x.file}>
          <input
            type="file"
            name="file"
            accept=".xlsx,.xls"
            required
            className="block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-sky-50 file:px-3 file:py-2 file:text-sky-800"
          />
        </FormField>
        <button type="submit" name="intent" value="check" disabled={pending} className="btn btn-secondary">
          {pending ? x.working : x.check}
        </button>
        <button type="submit" name="intent" value="save" disabled={pending} className="btn btn-primary">
          {pending ? x.working : x.save}
        </button>
      </div>
      {state && !pending && (
        <div className="flex flex-col gap-2">
          <Problems errors={state.errors} warnings={state.warnings} />
          {state.errors.length > 0 ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {x.failed}
            </p>
          ) : (
            <div role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              <p className="font-medium">
                {state.changes.length === 0 ? x.nothing : state.saved ? fmt(x.saved, { count: state.flights }) : x.checked}
              </p>
              <ul className="list-disc pl-5">
                {state.changes.map((c) => (
                  <li key={c.sheet}>
                    {fmt(x.change, { sheet: t.sheets[c.sheet], added: c.added.length, changed: c.changed.length, removed: c.removed.length })}
                    {c.removed.length > 0 && <p className="font-medium text-red-800">{fmt(x.removed, { names: c.removed.join("; ") })}</p>}
                    {c.off.length > 0 && <p className="font-medium text-orange-800">{fmt(x.off, { names: c.off.join("; ") })}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

function Input({ column, name = column.key, value, lookups, label }: { column: Column; name?: string; value: string; lookups?: Lookups; label?: string }) {
  const { field } = column;
  const common = { name, defaultValue: value, "aria-label": label };
  if (field.kind === "choice") {
    return (
      <select {...common} className="input">
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  if (field.kind === "lookup") {
    return (
      <select {...common} className="input" required={column.required}>
        <option value="">{column.required ? t.choose : t.fromRule}</option>
        {lookups?.[field.sheet].map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  return <input {...common} type={field.kind} className="input" />;
}

function Buttons({ pending, back, remove }: { pending: boolean; back: string; remove?: () => Promise<ActionResult> }) {
  const [result, removeAction, removing] = useActionState(async () => (remove ? remove() : null), null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="submit" disabled={pending || removing} className="btn btn-primary">
        {pending ? t.saving : t.save}
      </button>
      <Link href={back} className="btn btn-secondary">
        {messages.form.cancel}
      </Link>
      {remove && (
        <button
          type="button"
          disabled={pending || removing}
          className="btn btn-danger ml-auto"
          onClick={() => {
            if (confirm(t.confirmDelete)) startTransition(() => removeAction());
          }}
        >
          {t.delete}
        </button>
      )}
      <ActionFeedback result={result} />
    </div>
  );
}

const CELL_WIDTH = { text: "min-w-44", number: "w-24", choice: "w-36", lookup: "min-w-44" };

type RowAction = (state: RowState, formData: FormData) => Promise<RowState>;

/** A row of a sheet, asked for by its columns. */
export function RowForm({ sheet, action, remove, values, lookups, back }: {
  sheet: EditableSheet;
  action: RowAction;
  remove?: () => Promise<ActionResult>;
  values: Record<string, string>;
  lookups: Lookups;
  back: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form onSubmit={(event) => submitKept(event, formAction)} className="flex max-w-4xl flex-col gap-4">
      <Problems errors={state.problems ?? []} warnings={[]} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {COLUMNS[sheet]
          .filter((column) => !column.info)
          .map((column) => (
            <FormField key={column.key} label={column.header} hint={column.hint ?? (column.required || column.field.kind === "choice" ? undefined : messages.form.optional)} error={state.errors?.[column.key]}>
              <Input column={column} value={values[column.key] ?? ""} lookups={lookups} />
            </FormField>
          ))}
      </div>
      <Buttons pending={pending} back={back} remove={remove} />
    </form>
  );
}

/** A whole milestone set, with a few empty rows to add to it. */
export function SetForm({ action, remove, name, rows, back }: {
  action: RowAction;
  remove?: () => Promise<ActionResult>;
  name: string;
  rows: Record<string, string>[];
  back: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const columns = COLUMNS.sets.filter((column) => column.key !== "set");
  return (
    <form onSubmit={(event) => submitKept(event, formAction)} className="flex flex-col gap-4">
      <Problems errors={state.problems ?? []} warnings={[]} />
      <div className="max-w-md">
        <FormField label={t.headers.setName} error={state.errors?.set}>
          <input name="set" defaultValue={name} className="input" required />
        </FormField>
      </div>
      <p className="text-sm text-neutral-600">{t.setHint}</p>
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full min-w-4xl text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="px-2 py-2">
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="align-top">
                {columns.map((column) => (
                  <td key={column.key} className={`px-2 py-1 ${CELL_WIDTH[column.field.kind]}`}>
                    <Input column={column} name={`${column.key}.${i}`} value={row[column.key] ?? ""} label={`${column.header} ${i + 1}`} />
                    {state.errors?.[`${column.key}.${i}`] && <span className="text-xs text-red-700">{state.errors[`${column.key}.${i}`]}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Buttons pending={pending} back={back} remove={remove} />
    </form>
  );
}

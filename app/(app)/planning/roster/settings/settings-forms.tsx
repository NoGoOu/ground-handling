"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { LABOUR } from "@/lib/rostering/limits";
import { DAYPARTS, type RosterSettings } from "@/lib/rostering/settings";
import type { FormState } from "@/lib/validation/form";
import { minimumField, WEEKDAYS } from "@/lib/validation/roster-maker";

const t = messages.rosterMaker.settings;
type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

export function RosterSettingsForm({ action, initial }: { action: FormAction; initial: RosterSettings }) {
  const [state, formAction, pending] = useActionState(action, {});
  const people = (weekday: number, daypart: string) => initial.minimums.find((m) => m.weekday === weekday && m.daypart === daypart)?.people ?? 0;
  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-5">
      <FormMessage message={state.message} notice={state.notice} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t.dailyRest} hint={fmt(t.dailyRestHint, { min: LABOUR.reducedDailyRestMinutes })} error={state.errors?.dailyRestMinutes}>
          <input
            name="dailyRestMinutes"
            type="number"
            min={LABOUR.reducedDailyRestMinutes}
            max={1440}
            defaultValue={state.values?.dailyRestMinutes ?? initial.dailyRestMinutes}
            className="input max-w-32"
            required
          />
        </FormField>
        <FormField label={t.frameMonths} hint={fmt(t.frameMonthsHint, { max: LABOUR.maxFrameMonths })} error={state.errors?.frameMonths}>
          <input name="frameMonths" type="number" min={1} max={LABOUR.maxFrameMonths} defaultValue={state.values?.frameMonths ?? initial.frameMonths} className="input max-w-32" required />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="breakIsWork" defaultChecked={state.values ? state.values.breakIsWork === "on" : initial.breakIsWork} className="size-4" />
        {t.breakIsWork}
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">{t.minimums}</legend>
        <p className="text-sm text-neutral-600">{t.minimumsHint}</p>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <thead className="text-left text-xs text-neutral-600">
              <tr>
                <th className="py-1 pr-4">{t.weekday}</th>
                {DAYPARTS.map((part) => (
                  <th key={part} className="px-2 py-1">
                    {messages.rosterMaker.dayparts[part]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WEEKDAYS.map((weekday) => (
                <tr key={weekday}>
                  <th scope="row" className="pr-4 text-left font-medium">
                    {messages.myRoster.weekdays[weekday - 1]}
                  </th>
                  {DAYPARTS.map((part) => {
                    const name = minimumField(weekday, part);
                    return (
                      <td key={part} className="px-2 py-0.5">
                        <input
                          name={name}
                          type="number"
                          min={0}
                          max={50}
                          aria-label={`${messages.myRoster.weekdays[weekday - 1]}, ${messages.rosterMaker.dayparts[part]}`}
                          defaultValue={state.values?.[name] ?? people(weekday, part)}
                          className="input w-20 py-1"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {state.errors?.minimums && <p className="text-sm text-red-700">{state.errors.minimums}</p>}
      </fieldset>
      <button type="submit" disabled={pending} className="btn btn-primary self-start">
        {pending ? messages.form.saving : messages.form.save}
      </button>
    </form>
  );
}

export function CalendarDayForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormMessage message={state.message} notice={state.notice} />
      <div className="flex flex-wrap items-end gap-3">
        <FormField label={t.date} error={state.errors?.date}>
          <input name="date" type="date" defaultValue={state.values?.date ?? ""} className="input w-auto" required />
        </FormField>
        <FormField label={t.kind}>
          <select name="kind" defaultValue={state.values?.kind ?? "WORKDAY"} className="input w-auto">
            {Object.entries(t.kinds).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t.name} error={state.errors?.name}>
          <input name="name" maxLength={60} defaultValue={state.values?.name ?? ""} className="input" />
        </FormField>
        <button type="submit" disabled={pending} className="btn btn-secondary">
          {t.add}
        </button>
      </div>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { messages } from "@/lib/messages";
import { LABOUR } from "@/lib/rostering/limits";
import { DAYPARTS } from "@/lib/rostering/settings";
import { WEEKDAYS, type WorkerFormInput } from "@/lib/validation/roster-maker";
import type { WorkerFormState } from "./actions";

const t = messages.rosterMaker.worker;

export function WorkerForm({ action, initial }: { action: (state: WorkerFormState, formData: FormData) => Promise<WorkerFormState>; initial: WorkerFormInput }) {
  const [state, formAction, pending] = useActionState(action, {});
  const value = (key: keyof WorkerFormInput) => state.values?.[key] ?? initial[key];
  const [employment, setEmployment] = useState(initial.employment);
  const [rhythm, setRhythm] = useState(initial.rhythm);
  const full = employment === "FULL_TIME";

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <FormMessage message={state.message} notice={state.notice} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t.employment} error={state.errors?.employment}>
          <select name="employment" value={employment} onChange={(event) => setEmployment(event.target.value)} className="input">
            {Object.entries(t.employments).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t.weeklyHours} error={state.errors?.weeklyHours}>
          {/* Fixed in full time, and still sent with the form. */}
          <input
            key={employment}
            name="weeklyHours"
            type="number"
            min={1}
            max={full ? LABOUR.fullWeekHours : LABOUR.fullWeekHours - 1}
            readOnly={full}
            defaultValue={full ? LABOUR.fullWeekHours : value("employment") === "PART_TIME" ? value("weeklyHours") : ""}
            className={`input max-w-32 ${full ? "bg-neutral-100" : ""}`}
            required
          />
        </FormField>
        <FormField label={t.rhythm} error={state.errors?.rhythm}>
          <select name="rhythm" value={rhythm} onChange={(event) => setRhythm(event.target.value)} className="input">
            {Object.entries(t.rhythms).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        {rhythm === "THREE_TWO" && (
          <FormField label={t.cycleStart} hint={t.cycleStartHint} error={state.errors?.cycleStart}>
            <input name="cycleStart" type="date" defaultValue={value("cycleStart")} className="input w-auto" required />
          </FormField>
        )}
      </div>
      {rhythm === "FIXED" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-neutral-700">{t.fixedDays}</legend>
          <p className="text-sm text-neutral-500">{t.fixedDaysHint}</p>
          {WEEKDAYS.map((day) => {
            const label = messages.myRoster.weekdays[day - 1];
            return (
              <div key={day} className="flex items-center gap-2 text-sm">
                <span className="w-24">{label}</span>
                <input type="time" name={`start${day}`} aria-label={`${label}, ${t.start}`} defaultValue={value(`start${day}`)} className="input w-auto py-1" />–
                <input type="time" name={`end${day}`} aria-label={`${label}, ${t.end}`} defaultValue={value(`end${day}`)} className="input w-auto py-1" />
              </div>
            );
          })}
          {state.errors?.fixedDays && <p className="text-sm text-red-700">{state.errors.fixedDays}</p>}
        </fieldset>
      )}
      <FormField label={t.preference} error={state.errors?.preference}>
        <select name="preference" key={value("preference")} defaultValue={value("preference")} className="input max-w-xs">
          <option value="">{t.noPreference}</option>
          {DAYPARTS.map((part) => (
            <option key={part} value={part}>
              {messages.rosterMaker.dayparts[part]}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={t.note} error={state.errors?.note}>
        <input name="note" maxLength={200} defaultValue={value("note")} className="input" />
      </FormField>
      <button type="submit" disabled={pending} className="btn btn-primary self-start">
        {pending ? messages.form.saving : messages.form.save}
      </button>
    </form>
  );
}

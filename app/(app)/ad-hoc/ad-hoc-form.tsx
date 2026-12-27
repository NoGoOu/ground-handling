"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { messages } from "@/lib/messages";
import type { AdHocFormInput } from "@/lib/validation/adhoc";
import type { AdHocFormState } from "./actions";
import type { AdHocChoices } from "./form-data";

const t = messages.adHoc.form;

export function AdHocForm({
  action,
  choices,
  agents,
  initial,
  submitLabel,
  cancelHref,
}: {
  action: (state: AdHocFormState, formData: FormData) => Promise<AdHocFormState>;
  choices: AdHocChoices;
  /** Only when the task is made: later each place is assigned on its own. */
  agents?: { id: string; name: string }[];
  initial: AdHocFormInput;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const value = (key: Exclude<keyof AdHocFormInput, "requires">) => state.values?.[key] ?? initial[key];
  const requires = state.values?.requires ?? initial.requires;
  const error = (key: keyof AdHocFormInput) => state.errors?.[key];

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <FormMessage message={state.message} notice={state.notice} />
      <FormField label={t.name} error={error("name")}>
        <input name="name" defaultValue={value("name")} maxLength={80} className="input" required />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t.start} error={error("start")}>
          <input type="datetime-local" name="start" defaultValue={value("start")} className="input" required />
        </FormField>
        <FormField label={t.end} error={error("end")}>
          <input type="datetime-local" name="end" defaultValue={value("end")} className="input" required />
        </FormField>
        <FormField label={t.travelBefore} error={error("travelBeforeMinutes")}>
          <input type="number" min={0} name="travelBeforeMinutes" defaultValue={value("travelBeforeMinutes")} className="input" />
        </FormField>
        <FormField label={t.travelAfter} error={error("travelAfterMinutes")}>
          <input type="number" min={0} name="travelAfterMinutes" defaultValue={value("travelAfterMinutes")} className="input" />
        </FormField>
        <FormField label={t.headcount} hint={t.headcountHint} error={error("headcount")}>
          <input type="number" min={1} name="headcount" defaultValue={value("headcount")} className="input" required />
        </FormField>
        <FormField label={t.location} hint={messages.form.optional} error={error("location")}>
          <input name="location" defaultValue={value("location")} maxLength={60} className="input" />
        </FormField>
        <FormField label={t.taskType} error={error("taskTypeId")}>
          {/* The key keeps the choice: a select does not take a new defaultValue after a failed attempt. */}
          <select key={value("taskTypeId")} name="taskTypeId" defaultValue={value("taskTypeId")} className="input">
            {choices.taskTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t.flight} hint={t.flightHint} error={error("flightId")}>
          <select key={value("flightId")} name="flightId" defaultValue={value("flightId")} className="input">
            <option value="">{t.noFlight}</option>
            {choices.flights.map((flight) => (
              <option key={flight.id} value={flight.id}>
                {flight.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField label={t.description} hint={messages.form.optional} error={error("description")}>
        <textarea name="description" defaultValue={value("description")} maxLength={500} rows={3} className="input" />
      </FormField>
      <details className="rounded-lg border border-neutral-200 bg-white p-3" open={requires.length > 0}>
        <summary className="cursor-pointer text-sm font-medium text-neutral-700">{t.requires}</summary>
        <div key={requires.join()} className="mt-2 grid max-h-60 gap-1 overflow-y-auto sm:grid-cols-2">
          {choices.qualifications.map((q) => (
            <label key={q.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="requires" value={q.id} defaultChecked={requires.includes(q.id)} />
              {q.label}
            </label>
          ))}
        </div>
      </details>
      {agents && (
        <div className="flex flex-col gap-1">
          <FormField label={t.agent} error={error("agentId")}>
            <select key={value("agentId")} name="agentId" defaultValue={value("agentId")} className="input max-w-sm">
              <option value="">{t.system}</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </FormField>
          <p className="text-sm text-neutral-600">{t.agentHint}</p>
        </div>
      )}
      {state.confirm && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="confirmed" />
          {messages.adHoc.confirmRemoveLabel}
        </label>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? messages.form.saving : submitLabel}
        </button>
        <Link href={cancelHref} className="btn btn-secondary">
          {messages.form.cancel}
        </Link>
      </div>
    </form>
  );
}

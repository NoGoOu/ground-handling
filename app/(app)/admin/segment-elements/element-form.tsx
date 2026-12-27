"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { messages } from "@/lib/messages";
import type { ElementFormInput } from "@/lib/validation/timeline";
import type { ElementFormState } from "./actions";

const t = messages.timeline.elements;

/** A ready-made segment; the same form creates a new one. */
export function ElementForm({ action, initial, submitLabel }: {
  action: (state: ElementFormState, formData: FormData) => Promise<ElementFormState>;
  initial: ElementFormInput;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const value = (key: keyof ElementFormInput) => state.values?.[key] ?? initial[key];
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <FormMessage message={state.message} notice={state.notice} />
      <div className="flex flex-wrap items-end gap-3">
        <FormField label={t.name} error={state.errors?.name}>
          <input key={value("name")} name="name" defaultValue={value("name")} className="input" required maxLength={60} />
        </FormField>
        <FormField label={t.color} error={state.errors?.color}>
          <input key={value("color")} type="color" name="color" defaultValue={value("color")} className="h-10 w-16 rounded-md border border-neutral-300 bg-white p-1" />
        </FormField>
        <FormField label={t.order} error={state.errors?.order}>
          <input key={value("order")} type="number" name="order" min={0} max={9999} defaultValue={value("order")} className="input w-24" required />
        </FormField>
        <button type="submit" disabled={pending} className="btn btn-primary mb-0.5">
          {pending ? messages.form.saving : submitLabel}
        </button>
      </div>
    </form>
  );
}

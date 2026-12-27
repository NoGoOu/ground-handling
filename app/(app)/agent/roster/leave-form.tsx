"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { messages } from "@/lib/messages";
import type { LeaveFormState } from "./leave-actions";

const t = messages.leave;

export function LeaveForm({ action, firstDay }: { action: (state: LeaveFormState, formData: FormData) => Promise<LeaveFormState>; firstDay: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormMessage message={state.message} notice={state.notice} />
      <div className="flex flex-wrap items-start gap-3">
        <FormField label={t.firstDay} error={state.errors?.firstDay}>
          <input type="date" name="firstDay" min={firstDay} defaultValue={state.values?.firstDay ?? ""} className="input w-auto" required />
        </FormField>
        <FormField label={t.lastDay} error={state.errors?.lastDay}>
          <input type="date" name="lastDay" min={firstDay} defaultValue={state.values?.lastDay ?? ""} className="input w-auto" required />
        </FormField>
      </div>
      <FormField label={t.note} error={state.errors?.note}>
        <input name="note" maxLength={200} defaultValue={state.values?.note ?? ""} className="input max-w-md" />
      </FormField>
      <button type="submit" disabled={pending} className="btn btn-secondary btn-lg self-stretch sm:self-start">
        {t.submit}
      </button>
    </form>
  );
}

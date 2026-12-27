"use client";

import { useActionState } from "react";
import { messages } from "@/lib/messages";
import { runDispatchNow } from "./actions";

const t = messages.dispatch;

export function RunButton() {
  const [state, action, pending] = useActionState(runDispatchNow, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? t.running : t.runNow}
      </button>
      {state?.notice && !pending && (
        <p role="status" className="text-sm text-emerald-700">
          {state.notice}
        </p>
      )}
      {state?.error && !pending && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}

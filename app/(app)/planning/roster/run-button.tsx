"use client";

import { useState, useTransition } from "react";
import { messages } from "@/lib/messages";

interface Labels {
  submit: string;
  pending: string;
}
type Result = { notice?: string; warning?: string; error?: string };

/** A long step of the month with what came of it, which stays when there is nothing more to do (no confirmation: no button). */
export function RunButton({ action, confirm, labels = messages.rosterMaker.run }: { action: () => Promise<Result>; confirm: string | null; labels?: Labels }) {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      {confirm !== null && (
        <button
          type="button"
          disabled={pending}
          className="btn btn-primary self-start"
          onClick={() => {
            if (window.confirm(confirm)) start(async () => setResult(await action()));
          }}
        >
          {pending ? labels.pending : labels.submit}
        </button>
      )}
      {result.error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {result.error}
        </p>
      )}
      {result.notice && (
        <p role="status" className="text-sm text-emerald-700">
          {result.notice}
        </p>
      )}
      {result.warning && <p className="text-sm font-medium text-orange-700">⚠ {result.warning}</p>}
    </div>
  );
}

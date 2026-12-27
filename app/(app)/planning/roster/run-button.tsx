"use client";

import { useState, useTransition } from "react";
import { messages } from "@/lib/messages";

const t = messages.rosterMaker.run;

type Result = { notice?: string; warning?: string; error?: string };

export function RunButton({ action, confirm }: { action: () => Promise<Result>; confirm: string }) {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        className="btn btn-primary self-start"
        onClick={() => {
          if (window.confirm(confirm)) start(async () => setResult(await action()));
        }}
      >
        {pending ? t.pending : t.submit}
      </button>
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

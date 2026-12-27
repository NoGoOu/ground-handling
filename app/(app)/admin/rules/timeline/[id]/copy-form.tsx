"use client";

import { useState, useTransition } from "react";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import type { SaveResult } from "./actions";

const t = messages.timeline.copy;

export interface CopyTarget {
  id: string;
  label: string;
  /** How many segments the copy would replace. */
  segments: number;
}

/** Copies the saved timeline to other airlines or task types; `ready` when there is nothing unsaved. */
export function CopyForm({ targets, ready, copy }: {
  targets: readonly CopyTarget[];
  ready: boolean;
  copy: (targets: string[], withWindows: boolean) => Promise<SaveResult>;
}) {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [withWindows, setWithWindows] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [copying, startCopying] = useTransition();

  const onCopy = () => {
    const replaced = targets.filter((target) => chosen.includes(target.id) && target.segments > 0);
    if (replaced.length > 0 && !window.confirm(fmt(t.confirm, { names: replaced.map((target) => target.label).join(", ") }))) return;
    startCopying(async () => {
      const outcome = await copy([...chosen], withWindows);
      setResult(outcome);
      if (outcome.ok) setChosen([]);
    });
  };

  return (
    <details className="rounded-xl border border-neutral-200 bg-white p-4">
      <summary className="cursor-pointer text-base font-semibold">{t.title}</summary>
      <div className="flex flex-col gap-3 pt-3">
        <p className="max-w-3xl text-sm text-neutral-600">{t.hint}</p>
        {targets.length === 0 ? (
          <p className="text-sm text-neutral-600">{t.empty}</p>
        ) : (
          <>
            <fieldset className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              <legend className="mb-1 text-sm font-medium text-neutral-700">{t.targets}</legend>
              {targets.map((target) => (
                <label key={target.id} className="flex items-center gap-2 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={chosen.includes(target.id)}
                    onChange={(event) => setChosen(event.target.checked ? [...chosen, target.id] : chosen.filter((id) => id !== target.id))}
                    className="size-5 accent-sky-700"
                  />
                  {target.label}
                  <span className="text-neutral-500">{target.segments > 0 ? fmt(t.replaces, { count: target.segments }) : t.noSegments}</span>
                </label>
              ))}
            </fieldset>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={withWindows} onChange={(event) => setWithWindows(event.target.checked)} className="size-5 accent-sky-700" />
              {t.withWindows}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={onCopy} disabled={!ready || chosen.length === 0 || copying} className="btn btn-secondary">
                {copying ? t.copying : t.submit}
              </button>
              {!ready && <span className="text-sm text-neutral-600">{t.saveFirst}</span>}
              {ready && result?.ok && (
                <span role="status" className="text-sm text-emerald-700">
                  {result.text}
                </span>
              )}
            </div>
            {result && !result.ok && (
              <div role="alert" className="text-sm font-medium text-red-700">
                {result.problems.map((problem) => (
                  <p key={problem}>{problem}</p>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}

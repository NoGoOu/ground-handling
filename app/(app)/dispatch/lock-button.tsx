"use client";

import { useActionState } from "react";
import { ActionFeedback } from "@/components/action-feedback";
import { messages } from "@/lib/messages";
import { setLock } from "./actions";

const t = messages.dispatch.lock;

/** The padlock next to an assignment (docs/tervek/pi-teszt.md, "Mihez nyúlhat"); `label` names the part when there are two. */
export function LockButton({ boxId, adHoc = false, locked, label, withText = false }: { boxId: string; adHoc?: boolean; locked: boolean; label?: string; withText?: boolean }) {
  const [result, action, pending] = useActionState(setLock.bind(null, boxId, adHoc, !locked), null);
  const text = locked ? t.open : t.close;
  const title = `${label ? `${label}: ` : ""}${locked ? t.locked : t.free} ${text}`;
  return (
    <form action={action} className="inline-flex items-center gap-1">
      <button type="submit" disabled={pending} title={title} aria-label={title} aria-pressed={locked} className={`btn btn-secondary px-2 py-1 text-sm ${locked ? "" : "opacity-60"}`}>
        <span aria-hidden="true">{locked ? "🔒" : "🔓"}</span>
        {withText && <span className="ml-1">{text}</span>}
      </button>
      {result?.ok === false && <ActionFeedback result={result} />}
    </form>
  );
}

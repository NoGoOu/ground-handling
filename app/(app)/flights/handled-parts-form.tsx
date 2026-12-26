"use client";

import { useActionState, useRef } from "react";
import type { HandledParts } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";

const t = messages.handledParts;

/** Empty is the airline's own value, named when it is known. */
export function HandledPartsOptions({ airline }: { airline?: HandledParts }) {
  return (
    <>
      <option value="">{airline ? fmt(t.airlineDefaultIs, { value: t.values[airline] }) : t.airlineDefault}</option>
      {(["BOTH", "ARRIVAL", "DEPARTURE"] as const).map((value) => (
        <option key={value} value={value}>
          {t.values[value]}
        </option>
      ))}
    </>
  );
}

/** Which parts of a flight we handle; saves as soon as it changes. */
export function HandledPartsForm({
  action,
  value,
  airline,
}: {
  action: (state: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  value: HandledParts | null;
  airline: HandledParts;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    // Re-mount with the saved value after the page refreshes.
    <form ref={formRef} action={formAction} key={value ?? ""} aria-busy={pending} className={`flex flex-col gap-1 ${pending ? "opacity-60" : ""}`}>
      <select
        name="handledParts"
        aria-label={t.label}
        title={t.label}
        defaultValue={value ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className="input max-w-52 py-1 text-xs"
      >
        <HandledPartsOptions airline={airline} />
      </select>
      <noscript>
        <button type="submit" className="btn btn-secondary">
          {t.save}
        </button>
      </noscript>
      {state && !state.ok && <span className="text-sm text-red-700">{state.error}</span>}
    </form>
  );
}

"use client";

import { useActionState, useRef, useState } from "react";
import { ActionFeedback } from "@/components/action-feedback";
import type { AdHocMoment, TaskStatus } from "@/generated/prisma/enums";
import { AD_HOC_STEPS, afterStep } from "@/lib/adhoc";
import { messages } from "@/lib/messages";
import { assignPlace, correctTime, stepPlace } from "./actions";

const t = messages.adHoc;

/** Saves as soon as the selection changes. */
export function PlaceAssignment({ placeId, agentId, agents, label }: { placeId: string; agentId: string | null; agents: { id: string; name: string }[]; label: string }) {
  const [state, action, pending] = useActionState(assignPlace.bind(null, placeId), null);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} key={agentId} aria-busy={pending} className={`flex flex-col gap-1 ${pending ? "opacity-60" : ""}`}>
      <select name="agentId" aria-label={label} defaultValue={agentId ?? ""} onChange={() => form.current?.requestSubmit()} className="input py-1 text-sm">
        <option value="">{t.unassigned}</option>
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name}
          </option>
        ))}
      </select>
      <ActionFeedback result={state} />
    </form>
  );
}

export interface PlaceTime {
  moment: AdHocMoment;
  /** With the day when it is not the task's. */
  text: string;
  /** For the input of the correction. */
  input: string;
  by: string;
  canCorrect: boolean;
}

function TimeRow({ placeId, time }: { placeId: string; time: PlaceTime }) {
  const [result, action, pending] = useActionState(correctTime.bind(null, placeId, time.moment), null);
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-neutral-600">{t.moments[time.moment]}</span>
        <span className="font-semibold tabular-nums">{time.text}</span>
        <span className="text-xs text-neutral-500">{time.by}</span>
        {time.canCorrect && !editing && (
          <button type="button" onClick={() => setEditing(true)} disabled={pending} className="px-1 py-2 text-sm text-sky-700 hover:underline">
            {messages.task.correct}
          </button>
        )}
      </div>
      {editing && (
        <form action={action} onSubmit={() => setEditing(false)} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-neutral-500">{messages.task.timeInput}</span>
            <input type="datetime-local" name="time" defaultValue={time.input} required className="input" />
          </label>
          <button type="submit" disabled={pending} className="btn btn-primary btn-lg">
            {messages.task.saveTime}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="btn btn-secondary btn-lg">
            {messages.form.cancel}
          </button>
        </form>
      )}
      <ActionFeedback result={result} />
    </div>
  );
}

/** "Kezdés" and "Kész" with the recorded times, and a step back after a wrong tap. */
export function PlaceProgress({ placeId, status, times, canStep }: { placeId: string; status: TaskStatus; times: PlaceTime[]; canStep: boolean }) {
  const [result, action, pending] = useActionState(stepPlace.bind(null, placeId), null);
  return (
    <div className="flex flex-col gap-2">
      {times.map((time) => (
        <TimeRow key={time.moment} placeId={placeId} time={time} />
      ))}
      {canStep && (
        <form action={action} className="flex flex-wrap gap-2">
          {AD_HOC_STEPS.filter((step) => afterStep(status, step)).map((step) => (
            <button key={step} type="submit" name="step" value={step} disabled={pending} className={`btn btn-lg ${step === "back" ? "btn-secondary" : "btn-primary min-w-32"}`}>
              {step === "back" ? t.backFrom[status === "COMPLETED" ? "COMPLETED" : "IN_PROGRESS"] : t.steps[step]}
            </button>
          ))}
        </form>
      )}
      <ActionFeedback result={result} />
    </div>
  );
}

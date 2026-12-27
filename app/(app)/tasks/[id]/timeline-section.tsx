"use client";

import { useActionState, useState, useTransition } from "react";
import { ActionFeedback } from "@/components/action-feedback";
import { FormField } from "@/components/form-field";
import { TaskTimeline } from "@/components/task-timeline";
import type { ActionResult } from "@/lib/action";
import type { EndField, TimelineChange, TimelineEditing } from "@/lib/data/task-timeline";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { formatDateTime } from "@/lib/time";
import type { TaskTimelineData } from "@/lib/timeline/display";
import { resetTimeline, setSegment } from "./actions";

// The timeline on the task page, where the segments of this flight may be set
// (docs/spec/feladat-idovonal.md, "Egy járat szakaszai"). By typing only: on a phone a
// bar would be dragged by accident.

const t = messages.timeline;

function SegmentForm({ taskId, segmentId, fields, onClose }: { taskId: string; segmentId: string; fields: { start: EndField; end: EndField }; onClose: () => void }) {
  const [typed, setTyped] = useState({ start: fields.start.text, end: fields.end.text });
  const [result, action, pending] = useActionState(async (previous: ActionResult | null, formData: FormData) => {
    const saved = await setSegment(taskId, segmentId, previous, formData);
    if (saved.ok) onClose();
    return saved;
  }, null);
  const { save, saving, cancel, field, milestoneTime } = t.own;
  return (
    <form action={action} className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-3">
      <div className="grid max-w-sm grid-cols-2 gap-3">
        {(["start", "end"] as const).map((side) => (
          <div key={side}>
            <FormField label={t.sides[side]}>
              <input
                name={side}
                value={typed[side]}
                placeholder={fields[side].milestone ?? undefined}
                autoComplete="off"
                onChange={(event) => setTyped({ ...typed, [side]: event.target.value })}
                className="input"
              />
              {fields[side].milestone && <span className="text-xs text-neutral-600">{fmt(milestoneTime, { name: fields[side].milestone })}</span>}
            </FormField>
            <input type="hidden" name={`${side}Stamp`} value={fields[side].stamp} />
          </div>
        ))}
      </div>
      <p className="text-xs text-neutral-600">{field}</p>
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? saving : save}
        </button>
        <button type="button" onClick={onClose} className="btn btn-secondary">
          {cancel}
        </button>
      </div>
      <ActionFeedback result={result} />
    </form>
  );
}

function OwnNote({ taskId }: { taskId: string }) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-700">
      <p>{t.own.note}</p>
      <button
        type="button"
        disabled={pending}
        onClick={() => window.confirm(t.own.confirmReset) && start(async () => setResult(await resetTimeline(taskId)))}
        className="btn btn-secondary"
      >
        {t.own.reset}
      </button>
      <ActionFeedback result={result} />
    </div>
  );
}

function ChangeLog({ changes }: { changes: TimelineChange[] }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-neutral-700">{fmt(t.own.log, { count: changes.length })}</summary>
      <ul className="mt-1 flex flex-col divide-y divide-neutral-100">
        {changes.map(({ id, segment, by, at, ...ends }) => (
          <li key={id} className="py-1">
            {segment === null
              ? t.own.backToTemplate
              : (["start", "end"] as const)
                  .flatMap((side) => (ends[side] ? [fmt(t.own.change, { segment, side: t.sides[side].toLowerCase(), ...ends[side] })] : []))
                  .join(" · ")}
            <span className="ml-2 text-xs text-neutral-500">{fmt(t.own.by, { name: by, time: formatDateTime(at) })}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function TimelineSection({ taskId, data, day, editing, changes }: {
  taskId: string;
  data: TaskTimelineData;
  day: string;
  /** Null when the user may not set the segments, or the task is completed. */
  editing: TimelineEditing | null;
  changes: TimelineChange[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const fields = selected ? editing?.fields[selected] : undefined;
  const picking = editing
    ? {
        selected,
        onSelect: setSelected,
        sheet: selected && fields && (
          <SegmentForm key={`${selected} ${fields.start.stamp} ${fields.end.stamp}`} taskId={taskId} segmentId={selected} fields={fields} onClose={() => setSelected(null)} />
        ),
      }
    : undefined;
  return (
    <TaskTimeline data={data} day={day} picking={picking}>
      {editing?.own && <OwnNote taskId={taskId} />}
      {changes.length > 0 && <ChangeLog changes={changes} />}
    </TaskTimeline>
  );
}

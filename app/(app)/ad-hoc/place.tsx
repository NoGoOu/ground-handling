import { StatusBadge, TaskTypeBadge } from "@/components/badges";
import { momentsOf, placeLabel } from "@/lib/adhoc";
import type { AdHocPlaceView, AdHocTaskView } from "@/lib/data/adhoc";
import { flightLabel } from "@/lib/flight";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canChangeTaskStatus, canRecordMilestone, placeAssignment, type Actor } from "@/lib/permissions";
import { formatDateTime, formatTimeOnDay, toLocalDateTimeInput } from "@/lib/time";
import { PlaceProgress } from "./place-forms";

const t = messages.adHoc;

/** The progress of a place, with what the viewer may do on it. */
export function PlaceState({ place, viewer, day }: { place: AdHocPlaceView; viewer: Actor; day: string }) {
  const assignment = placeAssignment(place.agentId);
  const times = momentsOf(place.status).flatMap((moment) => {
    const record = place.records.find((r) => r.moment === moment);
    if (!record) return [];
    const { recordedBy, updatedBy, updatedAt } = record;
    return [
      {
        moment,
        text: formatTimeOnDay(record.actualTime, day),
        input: toLocalDateTimeInput(record.actualTime),
        by:
          updatedBy && updatedAt
            ? fmt(messages.task.updatedBy, { name: updatedBy.name, time: formatDateTime(updatedAt) })
            : fmt(messages.task.recordedBy, { name: recordedBy.name, time: formatDateTime(record.recordedAt) }),
        canCorrect: canRecordMilestone(viewer, assignment, "ARRIVAL_PART", record),
      },
    ];
  });
  return (
    <PlaceProgress
      placeId={place.id}
      status={place.status}
      times={times}
      canStep={canChangeTaskStatus(viewer, assignment) && canRecordMilestone(viewer, assignment, "ARRIVAL_PART", null)}
    />
  );
}

/** The agent's own place among their tasks (docs/tervek/adhoc-feladatok.md, "Hol látszik"). */
export function OwnPlaceCard({ task, place, viewer, day }: { task: AdHocTaskView; place: AdHocPlaceView; viewer: Actor; day: string }) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xl font-bold">{placeLabel(task.name, place.number, task.places.length)}</span>
        <TaskTypeBadge taskType={{ name: task.taskType.name, label: task.taskType.code }} />
        <StatusBadge status={place.status} />
      </div>
      <div className="text-lg tabular-nums">
        {formatTimeOnDay(task.start, day)}–{formatTimeOnDay(task.end, day)}
      </div>
      {(task.travelBeforeMinutes > 0 || task.travelAfterMinutes > 0) && (
        <div className="text-neutral-700">{fmt(t.window, { from: formatTimeOnDay(task.window.start, day), to: formatTimeOnDay(task.window.end, day) })}</div>
      )}
      {(task.location || task.flight) && <div className="text-neutral-700">{[task.location, task.flight && flightLabel(task.flight)].filter(Boolean).join(" · ")}</div>}
      {task.description && <div className="whitespace-pre-line text-neutral-600">{task.description}</div>}
      <PlaceState place={place} viewer={viewer} day={day} />
    </li>
  );
}

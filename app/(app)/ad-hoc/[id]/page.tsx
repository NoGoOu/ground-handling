import Link from "next/link";
import { notFound } from "next/navigation";
import { getDispatchState } from "@/lib/data/dispatch";
import { listAgentOptions } from "@/lib/data/users";
import { StatusBadge, TaskTypeBadge } from "@/components/badges";
import { RowButton } from "@/components/row-button";
import { hasStarted, placeLabel } from "@/lib/adhoc";
import { getAdHocTask, listAdHocEvents, type AdHocLogged } from "@/lib/data/adhoc";
import { describeBoxConflicts, getBoardForDay } from "@/lib/data/board";
import { flightLabel } from "@/lib/flight";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTask, canAssignToAgent, canManageAdHoc, canOpenAdHoc, placeAssignment } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { formatDateTime, formatTimeOnDay, toLocalDate, toLocalDateTimeInput } from "@/lib/time";
import { AdHocForm } from "../ad-hoc-form";
import { deleteAdHoc, updateAdHoc } from "../actions";
import { loadAdHocChoices } from "../form-data";
import { LockButton } from "../../dispatch/lock-button";
import { PlaceState } from "../place";
import { PlaceAssignment } from "../place-forms";

const t = messages.adHoc;

type AdHocEvents = Awaited<ReturnType<typeof listAdHocEvents>>;

const loggedText = (key: keyof AdHocLogged, value: string | null) =>
  value === null ? "–" : key === "start" || key === "end" ? formatDateTime(new Date(value)) : value;

function Log({ events }: { events: AdHocEvents }) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {events.map((event) => {
        const changes = Object.entries((event.changes ?? {}) as Partial<Record<keyof AdHocLogged, [string | null, string | null]>>) as [
          keyof AdHocLogged,
          [string | null, string | null],
        ][];
        return (
          <li key={event.id}>
            <span className="text-neutral-500 tabular-nums">{formatDateTime(event.createdAt)}</span> <span className="font-medium">{event.createdBy?.name ?? messages.dispatch.system}</span>{" "}
            {fmt(t.events[event.kind], {
              place: event.placeNumber ?? "",
              from: event.fromAgent?.name ?? t.unassigned,
              to: event.toAgent?.name ?? t.unassigned,
            })}
            {changes.length > 0 && (
              <ul className="ml-4 list-disc text-neutral-600">
                {changes.map(([key, [before, after]]) => (
                  <li key={key}>{fmt(t.change, { field: t.fields[key], before: loggedText(key, before), after: loggedText(key, after) })}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function AdHocTaskPage(props: PageProps<"/ad-hoc/[id]">) {
  const user = await requireCapability(canOpenAdHoc);
  const { id } = await props.params;
  const task = await getAdHocTask(id);
  if (!task) notFound();
  const day = toLocalDate(task.start);
  const started = hasStarted(task.places);
  const editable = canManageAdHoc(user) && !started;
  const [events, choices, board, agents, { inUse }] = await Promise.all([
    listAdHocEvents(id),
    editable ? loadAdHocChoices(day, task.flightId) : null,
    getBoardForDay(day),
    listAgentOptions(task.places.map((place) => place.agentId)),
    getDispatchState(),
  ]);
  const boxes = new Map(board.lanes.flatMap((lane) => lane.boxes).map((box) => [box.taskId, box]));

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/ad-hoc?date=${day}`} className="self-start text-sm text-sky-700 hover:underline">
        {t.back}
      </Link>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{task.name}</h1>
          <TaskTypeBadge taskType={{ name: task.taskType.name, label: task.taskType.code }} />
        </div>
        <p className="text-neutral-700">
          {formatDateTime(task.start)}–{formatTimeOnDay(task.end, day)}
          {task.location && <> · {task.location}</>}
          {task.flight && <> · {flightLabel(task.flight)}</>}
        </p>
        {(task.travelBeforeMinutes > 0 || task.travelAfterMinutes > 0) && (
          <p className="text-sm text-neutral-600">{fmt(t.window, { from: formatTimeOnDay(task.window.start, day), to: formatTimeOnDay(task.window.end, day) })}</p>
        )}
        {task.description && <p className="max-w-2xl whitespace-pre-line text-neutral-700">{task.description}</p>}
        <p className="text-sm text-neutral-500">{fmt(t.createdBy, { name: task.createdBy.name, time: formatDateTime(task.createdAt) })}</p>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{t.places}</h2>
        <ul className="flex flex-col divide-y divide-neutral-100">
          {task.places.map((place) => {
            const label = placeLabel(task.name, place.number, task.places.length);
            const box = boxes.get(place.id);
            // Whom the viewer may give it to, and whoever has it now.
            const offered = agents.filter((agent) => agent.id === place.agentId || (agent.active && canAssignToAgent(user, agent.id)));
            return (
              <li key={place.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium">{label}</span>
                  <StatusBadge status={place.status} />
                  {canAssignTask(user, placeAssignment(place.agentId)) ? (
                    <PlaceAssignment placeId={place.id} agentId={place.agentId} agents={offered.map(({ id, name }) => ({ id, name }))} label={label} />
                  ) : (
                    <span>{place.agent?.name ?? t.unassigned}</span>
                  )}
                  {inUse && canAssignTask(user, placeAssignment(place.agentId)) && <LockButton boxId={`${place.id}:WHOLE`} adHoc locked={place.locked} />}
                </div>
                {box && box.conflicts.length > 0 && <p className="text-sm text-red-800">⚠ {describeBoxConflicts(box)}</p>}
                <PlaceState place={place} viewer={user} day={day} />
              </li>
            );
          })}
        </ul>
      </section>

      {canManageAdHoc(user) && started && <p className="text-sm text-neutral-600">{t.locked}</p>}
      {choices && (
        <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
          <h2 className="font-semibold">{t.edit}</h2>
          <AdHocForm
            action={updateAdHoc.bind(null, id)}
            choices={choices}
            initial={{
              name: task.name,
              description: task.description ?? "",
              taskTypeId: task.taskTypeId,
              start: toLocalDateTimeInput(task.start),
              end: toLocalDateTimeInput(task.end),
              travelBeforeMinutes: String(task.travelBeforeMinutes),
              travelAfterMinutes: String(task.travelAfterMinutes),
              headcount: String(task.places.length),
              location: task.location ?? "",
              flightId: task.flightId ?? "",
              agentId: "",
              requires: task.requirements.map((r) => r.qualification.id),
            }}
            submitLabel={t.form.save}
            cancelHref={`/ad-hoc?date=${day}`}
          />
          <div className="border-t border-neutral-100 pt-3">
            <RowButton action={deleteAdHoc.bind(null, id, task.start)} label={t.delete} confirm={t.confirmDelete} />
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{t.log}</h2>
        <Log events={events} />
      </section>
    </div>
  );
}

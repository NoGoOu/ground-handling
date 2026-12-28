import Link from "next/link";
import {
  CancelBadges,
  DelayBadge,
  LateBadge,
  MissingBadge,
  PrimaryFallbackBadge,
  SlotBadge,
  StatusBadge,
  SurplusBadge,
  TaskTypeBadge,
  TypeBadge,
} from "@/components/badges";
import { TaskLink } from "@/components/task-link";
import { DateNav } from "@/components/date-nav";
import { TimeStack } from "@/components/time-stack";
import { listAdHocTasks } from "@/lib/data/adhoc";
import { currentSlots } from "@/lib/data/slots";
import { groupByFlight, listFlightsWithoutTask, listTaskViewsForDay, taskAssignment, type TaskView } from "@/lib/data/tasks";
import { listAgentOptions } from "@/lib/data/users";
import { flightLabel } from "@/lib/flight";
import { getDispatchState } from "@/lib/data/dispatch";
import { isLocked } from "@/lib/dispatch/locks";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTasks, canManageAdHoc, canManageFlights, canOpenAdHoc, canViewTask } from "@/lib/permissions";
import { dateParam } from "@/lib/search-params";
import { requireCapability } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { slotLateness } from "@/lib/telex/slot";
import { localDayRange, toLocalDate } from "@/lib/time";
import { LockButton } from "../dispatch/lock-button";
import { AdHocList } from "../ad-hoc/ad-hoc-list";
import { assignAgents, setHandledParts } from "./actions";
import { AssignmentForm, type AgentOption } from "./assignment-form";
import { HandledPartsForm } from "./handled-parts-form";

const t = messages.flights;
const tt = messages.times;

function AgentsCell({ task, agents, withLocks }: { task: TaskView; agents: AgentOption[]; withLocks: boolean }) {
  // A task without a part of the flight (docs/spec/jaratok.md,
  // "Feladattípusok") has nobody to assign.
  const { kind } = task.timeline;
  if (!kind) return <span className="text-neutral-500">{messages.flightKind.NONE}</span>;
  return (
    <div className="flex items-start gap-1">
      <AssignmentForm
        action={assignAgents.bind(null, task.id)}
        type={task.timeline.shape.type}
        kind={kind}
        agents={agents}
        arrivalAgentId={task.arrivalAgent?.id ?? null}
        departureAgentId={task.departureAgent?.id ?? null}
      />
      {withLocks && (
        <div className="flex flex-col gap-1">
          {task.timeline.shape.windows.map(({ part }) => (
            <LockButton key={part} boxId={`${task.id}:${part}`} locked={isLocked(part, task.locks)} label={part === "WHOLE" ? undefined : part === "ARRIVAL_PART" ? messages.assignment.arrival : messages.assignment.departure} />
          ))}
        </div>
      )}
    </div>
  );
}

export default async function FlightsPage(props: PageProps<"/flights">) {
  const user = await requireCapability(canManageFlights);
  const { date: dateValue } = await props.searchParams;
  const date = dateParam(dateValue);
  const [tasks, withoutTask, adHoc, dispatching] = await Promise.all([
    listTaskViewsForDay(date),
    listFlightsWithoutTask(date),
    // The day's work without a flight (docs/spec/adhoc-feladatok.md, "Hol látszik").
    canOpenAdHoc(user) ? listAdHocTasks(localDayRange(date)) : null,
    getDispatchState(),
  ]);
  // The list is per flight; its tasks come together, the primary one first
  // (docs/spec/jaratok.md, "Feladattípusok").
  const flights = groupByFlight(tasks);
  const agents = await listAgentOptions(tasks.flatMap((task) => [task.arrivalAgent?.id ?? null, task.departureAgent?.id ?? null]));
  // "Slot hh:mm" (docs/spec/uzenetek.md, "Slotüzenetek (SAM, SRM)"), warning
  // against the primary task's planned off-block.
  const [slots, settings] = await Promise.all([currentSlots(flights.map((f) => f.primary.flight.id)), getSettings()]);
  const slotBadge = (primary: TaskView) => {
    const slot = slots.get(primary.flight.id);
    if (!slot) return null;
    const late = slotLateness(primary.timeline.departureAnchor, slot, settings.slotToleranceMinutes) !== null;
    return <SlotBadge ctot={slot.ctot} target={slot.targetOffBlock} late={late} />;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{messages.pages.flights}</h1>
          <p className="text-sm text-neutral-600">{fmt(t.count, { count: flights.length + withoutTask.length })}</p>
        </div>
        <Link href="/flights/new" className="btn btn-primary">
          {t.newFlight}
        </Link>
      </div>
      <DateNav basePath="/flights" date={date} today={toLocalDate(new Date())} />

      {adHoc && (
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{messages.adHoc.title}</h2>
            {canManageAdHoc(user) && (
              <Link href={`/ad-hoc/new?date=${date}`} className="text-sm text-sky-700 hover:underline">
                {messages.adHoc.create}
              </Link>
            )}
          </div>
          <AdHocList tasks={adHoc} day={date} open={dispatching.lastOpen} />
        </section>
      )}

      {flights.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-neutral-600">
          {t.empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600 uppercase">
              <tr>
                <th className="px-3 py-2">{t.columns.flight}</th>
                <th className="px-3 py-2">{t.columns.stand}</th>
                <th className="px-3 py-2">{t.columns.arrival}</th>
                <th className="px-3 py-2">{t.columns.departure}</th>
                <th className="px-3 py-2">{t.columns.tasks}</th>
                <th className="px-3 py-2">
                  <span className="sr-only">{t.edit}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {flights.map(({ primary, tasks: flightTasks }) => (
                <tr key={primary.flight.id} className="align-top">
                  <td className="px-3 py-2">
                    <TaskLink
                      taskId={primary.id}
                      canOpen={canViewTask(user, taskAssignment(primary))}
                      className={`font-semibold text-sky-700 hover:underline ${
                        primary.flight.arrivalCancelled && primary.flight.departureCancelled ? "line-through" : ""
                      }`}
                    >
                      {flightLabel(primary.flight)}
                    </TaskLink>
                    <div className="text-xs text-neutral-500">{primary.flight.airline.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <LateBadge late={primary.late} />
                      <CancelBadges arrival={primary.flight.arrivalCancelled} departure={primary.flight.departureCancelled} />
                      <MissingBadge arrival={primary.flight.arrivalMissing} departure={primary.flight.departureMissing} />
                      <PrimaryFallbackBadge shown={primary.flight.primaryFallback} />
                    </div>
                    <div className="mt-1">
                      <HandledPartsForm
                        action={setHandledParts.bind(null, primary.flight.id)}
                        value={primary.flight.handledParts}
                        airline={primary.flight.airlineHandledParts}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2 font-medium">{primary.flight.stand ?? t.noStand}</td>
                  <td className={`px-3 py-2 ${primary.flight.arrivalCancelled ? "line-through opacity-60" : ""}`}>
                    <TimeStack
                      day={date}
                      entries={[
                        { label: tt.sta, time: primary.flight.sta },
                        { label: tt.eta, time: primary.flight.eta },
                        { label: tt.ata, time: primary.timeline.effectiveAta, emphasis: true },
                      ]}
                    />
                  </td>
                  <td className={`px-3 py-2 ${primary.flight.departureCancelled ? "line-through opacity-60" : ""}`}>
                    <TimeStack
                      day={date}
                      entries={[
                        { label: tt.std, time: primary.flight.std },
                        { label: tt.etd, time: primary.flight.etd },
                        { label: tt.atd, time: primary.timeline.effectiveAtd, emphasis: true },
                      ]}
                    />
                    <div className="mt-1 flex flex-wrap gap-1">
                      <DelayBadge minutes={primary.timeline.delayMinutes} />
                      {slotBadge(primary)}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {/* One line per task (docs/spec/jaratok.md, "Feladattípusok"): type, turnaround type, status, agents. */}
                    <ul className="flex flex-col gap-2">
                      {flightTasks.map((task) => (
                        <li key={task.id} className="flex flex-wrap items-start gap-2">
                          <TaskLink taskId={task.id} canOpen={canViewTask(user, taskAssignment(task))} title={t.openTask} className="flex flex-wrap items-center gap-1">
                            <TaskTypeBadge taskType={task.taskType} />
                            <TypeBadge type={task.timeline.shape.type} kind={task.timeline.activeKind ?? task.timeline.kind} />
                            <StatusBadge status={task.status} />
                            <SurplusBadge surplus={task.surplus} />
                          </TaskLink>
                          <AgentsCell task={task} agents={agents} withLocks={dispatching.inUse && canAssignTasks(user)} />
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link href={`/flights/${primary.flight.id}/edit`} className="text-sky-700 hover:underline">
                      {t.edit}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {withoutTask.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-4">
          <h2 className="font-semibold">{t.withoutTask}</h2>
          <p className="text-sm text-neutral-600">{t.withoutTaskHint}</p>
          <ul className="flex flex-col divide-y divide-neutral-100 text-sm">
            {withoutTask.map((flight) => (
              <li key={flight.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-semibold">{flightLabel(flight)}</span>
                <span className="text-neutral-500">{flight.airline.name}</span>
                {flight.sta && <TimeStack day={date} entries={[{ label: tt.sta, time: flight.sta }]} />}
                {flight.std && <TimeStack day={date} entries={[{ label: tt.std, time: flight.std }]} />}
                <HandledPartsForm
                  action={setHandledParts.bind(null, flight.id)}
                  value={flight.handledParts}
                  airline={flight.airline.handledParts}
                />
                <Link href={`/flights/${flight.id}/edit`} className="text-sky-700 hover:underline">
                  {t.edit}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

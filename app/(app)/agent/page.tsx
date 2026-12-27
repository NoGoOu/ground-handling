import Link from "next/link";
import { Fragment } from "react";
import { CancelBadges, DelayBadge, LateBadge, OjtBadge, StatusBadge, SurplusBadge, TaskTypeBadge, TypeBadge } from "@/components/badges";
import { DateNav } from "@/components/date-nav";
import { RosterDaySummary } from "@/components/roster-day";
import { TimeStack } from "@/components/time-stack";
import type { BoardBlock } from "@/lib/board";
import { listAdHocTasks } from "@/lib/data/adhoc";
import { listAgentBlocks, listOwnRoster } from "@/lib/data/shifts";
import { listTaskViewsForDay, taskAssignment, worksOnTask, type TaskView } from "@/lib/data/tasks";
import { flightLabel } from "@/lib/flight";
import { dayAnchors } from "@/lib/flight-day";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { assignedParts, canReportFault, canViewOwnTasks, canViewRosterOf, canViewTask, traineeParts } from "@/lib/permissions";
import { dateParam } from "@/lib/search-params";
import { requireCapability, type CurrentUser } from "@/lib/session";
import { formatTimeOnDay, localDayRange, toLocalDate } from "@/lib/time";
import { hasPart } from "@/lib/turnaround";
import { OwnPlaceCard } from "../ad-hoc/place";

const t = messages.agent;
const tt = messages.times;

function TaskCard({ task, user, day }: { task: TaskView; user: CurrentUser; day: string }) {
  const assignment = taskAssignment(task);
  // A trainee works their parts next to the mentor (docs/spec/kepzes.md, "On
  // the job gyakorlás (OJT)").
  const practice = traineeParts(user, assignment);
  const parts = [...assignedParts(user, assignment), ...practice];
  const next = task.timeline.rows.find((row) => parts.includes(row.milestone.part) && !row.actual);

  return (
    <li>
      <Link
        href={`/tasks/${task.id}`}
        className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm active:bg-neutral-50"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xl font-bold">{flightLabel(task.flight)}</span>
          <TaskTypeBadge taskType={task.taskType} />
          {practice.length > 0 && <OjtBadge />}
          <StatusBadge status={task.status} />
          <SurplusBadge surplus={task.surplus} />
          <TypeBadge type={task.timeline.shape.type} kind={task.timeline.activeKind ?? task.timeline.kind} />
          <LateBadge late={task.late} />
          <CancelBadges arrival={task.flight.arrivalCancelled} departure={task.flight.departureCancelled} />
          <DelayBadge minutes={task.timeline.delayMinutes} />
        </div>
        <div className="text-neutral-700">
          {fmt(messages.task.stand, { stand: task.flight.stand ?? messages.flightForm.none })} ·{" "}
          {practice.length > 0
            ? fmt(messages.ojt.myParts, { parts: practice.map((p) => messages.part[p]).join(", ") })
            : fmt(t.myParts, { parts: parts.map((p) => messages.part[p]).join(", ") })}
        </div>
        <div className="grid grid-cols-2 gap-3 text-base">
          {hasPart(task.timeline.kind, "ARRIVAL_PART") && (
            <div className={task.flight.arrivalCancelled ? "line-through opacity-60" : ""}>
              <TimeStack
                day={day}
                entries={[
                  { label: tt.sta, time: task.flight.sta },
                  { label: tt.eta, time: task.flight.eta },
                  { label: tt.ata, time: task.timeline.effectiveAta, emphasis: true },
                ]}
              />
            </div>
          )}
          {hasPart(task.timeline.kind, "DEPARTURE_PART") && (
            <div className={task.flight.departureCancelled ? "line-through opacity-60" : ""}>
              <TimeStack
                day={day}
                entries={[
                  { label: tt.std, time: task.flight.std },
                  { label: tt.etd, time: task.flight.etd },
                  { label: tt.atd, time: task.timeline.effectiveAtd, emphasis: true },
                ]}
              />
            </div>
          )}
        </div>
        <div className="rounded-lg bg-sky-50 px-3 py-2 font-medium text-sky-900">
          {next
            ? fmt(t.next, { name: next.milestone.name, time: formatTimeOnDay(next.planned, day) })
            : t.allRecorded}
        </div>
      </Link>
    </li>
  );
}

/** A non-operative block of the agent's own roster, travel time included. */
function BlockCard({ block, day }: { block: BoardBlock; day: string }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-violet-200 bg-violet-50 p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xl font-bold text-violet-900">{block.label}</span>
        <span className="text-lg text-violet-900 tabular-nums">
          {formatTimeOnDay(block.segment.start, day)}–{formatTimeOnDay(block.segment.end, day)}
        </span>
      </div>
      <div className="text-violet-800">
        {fmt(t.blockTravel, { from: formatTimeOnDay(block.start, day), to: formatTimeOnDay(block.end, day) })}
      </div>
      {block.location && <div className="text-neutral-700">{block.location}</div>}
      {block.description && <div className="text-neutral-600">{block.description}</div>}
    </li>
  );
}

export default async function AgentPage(props: PageProps<"/agent">) {
  const user = await requireCapability(canViewOwnTasks);
  const { date: dateValue } = await props.searchParams;
  const date = dateParam(dateValue);
  // The day's own shift above the tasks (docs/spec/beosztas.md, "Az ügynök
  // saját beosztása és a naptár").
  const showRoster = canViewRosterOf(user, user.id);
  const [taskViews, adHoc, blocks, rosterDays] = await Promise.all([
    // Only the flights the agent works on, as an agent or a trainee
    // (docs/spec/kepzes.md, "On the job gyakorlás (OJT)"), are loaded and
    // worked out (docs/spec/jaratok.md, "Nézetek").
    listTaskViewsForDay(date, (view) => worksOnTask(view, user.id), { personId: user.id }),
    listAdHocTasks(localDayRange(date), user.id),
    listAgentBlocks(user.id, date),
    showRoster ? listOwnRoster(user.id, date, 1) : Promise.resolve([]),
  ]);
  const tasks = taskViews.filter((task) => canViewTask(user, taskAssignment(task)));

  // Tasks, ad hoc tasks and blocks share one list, in time order.
  const items = [
    ...tasks.map((task) => ({
      key: task.id,
      at: task.timeline.shape.windows[0]?.start ?? dayAnchors(task.timeline).order,
      node: <TaskCard task={task} user={user} day={date} />,
    })),
    ...adHoc.flatMap((task) =>
      task.places
        .filter((place) => place.agentId === user.id)
        .map((place) => ({ key: place.id, at: task.window.start, node: <OwnPlaceCard task={task} place={place} viewer={user} day={date} /> })),
    ),
    ...blocks.map((block) => ({ key: block.id, at: block.start, node: <BlockCard block={block} day={date} /> })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{messages.pages.agent}</h1>
        <div className="flex flex-wrap gap-2">
          {/* The own roster, published and actual (docs/spec/beosztas.md, "Az ügynök saját beosztása és a naptár"). */}
          {canViewRosterOf(user, user.id) && (
            <Link href="/agent/roster" className="btn btn-secondary btn-lg">
              {messages.myRoster.title}
            </Link>
          )}
          {/* A fault on a piece of equipment, one tap away on the apron (docs/spec/eszkozok.md, "Hibajegy"). */}
          {canReportFault(user) && (
            <Link href="/faults/new" className="btn btn-secondary btn-lg">
              {messages.faults.report}
            </Link>
          )}
        </div>
      </div>
      <DateNav basePath="/agent" date={date} today={toLocalDate(new Date())} />
      {rosterDays[0] && <RosterDaySummary day={rosterDays[0]} />}
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-neutral-600">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <Fragment key={item.key}>{item.node}</Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}

import Link from "next/link";
import { LeaveBadge } from "@/components/leave-badge";
import { RowButton } from "@/components/row-button";
import { listLeaveForPlanner, type PlannerLeave } from "@/lib/data/leave";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canPlan } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { formatDateTime, formatDayShort, toLocalDate } from "@/lib/time";
import { decideLeaveAction } from "./actions";

// The leave requests (docs/tervek/beosztas-keszito.md, "Szabadság").

const l = messages.leave;
const t = l.planner;

function LeaveTable({ requests }: { requests: PlannerLeave[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600 uppercase">
          <tr>
            {Object.values(t.columns).map((label) => (
              <th key={label} className="px-3 py-2">
                {label}
              </th>
            ))}
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {requests.map((request) => (
            <tr key={request.id} className="align-top">
              <td className="px-3 py-2 font-medium">{request.agent.name}</td>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                {fmt(l.period, { first: request.firstDay, last: request.lastDay })}
                <span className="block text-xs text-neutral-500">{fmt(t.asked, { time: formatDateTime(request.createdAt) })}</span>
              </td>
              <td className="px-3 py-2 text-neutral-600">{request.note}</td>
              <td className="px-3 py-2">
                <LeaveBadge status={request.status} ownRight={request.ownRight} />
                {request.decidedAt && (
                  <span className="block text-xs text-neutral-500">
                    {fmt(t.decidedBy, { name: request.decidedBy ?? t.simulation, time: formatDateTime(request.decidedAt) })}
                  </span>
                )}
              </td>
              <td className="px-3 py-2">
                {request.shifts.map(({ day, published }) => (
                  <Link key={day} href={`/shifts/${request.agent.id}/${day}`} className="mr-2 inline-block whitespace-nowrap text-sky-700 hover:underline">
                    {fmt(published ? t.shiftActual : t.shiftDraft, { day: formatDayShort(day) })}
                  </Link>
                ))}
              </td>
              <td className="px-3 py-2">
                <span className="flex flex-wrap gap-2">
                  {request.status !== "APPROVED" && <RowButton action={decideLeaveAction.bind(null, request.id, true)} label={t.approve} />}
                  {request.status !== "REJECTED" && (
                    <RowButton action={decideLeaveAction.bind(null, request.id, false)} label={t.reject} confirm={request.ownRight ? t.confirmOwnRight : undefined} />
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function LeavePage() {
  await requireCapability(canPlan);
  const requests = await listLeaveForPlanner(toLocalDate(new Date()));
  const waiting = requests.filter((request) => request.status === "REQUESTED");
  const decided = requests.filter((request) => request.status !== "REQUESTED");

  return (
    <div className="flex flex-col gap-4">
      <Link href="/planning" className="self-start text-sm text-sky-700 hover:underline">
        {t.back}
      </Link>
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <p className="max-w-3xl text-sm text-neutral-600">
        {l.ownRightHint} {t.shiftHint}
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{t.waiting}</h2>
        {waiting.length === 0 ? <p className="text-sm text-neutral-600">{t.noWaiting}</p> : <LeaveTable requests={waiting} />}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{t.decided}</h2>
        {decided.length === 0 ? <p className="text-sm text-neutral-600">{t.noDecided}</p> : <LeaveTable requests={decided} />}
      </section>
    </div>
  );
}

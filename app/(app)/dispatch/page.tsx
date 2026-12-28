import Link from "next/link";
import { DateNav } from "@/components/date-nav";
import { RowButton } from "@/components/row-button";
import type { ConflictKind } from "@/lib/board";
import { getDispatchDay, getDispatchState, listDispatchLog } from "@/lib/data/dispatch";
import { loadLevel } from "@/lib/dispatch/coverage";
import { dispatchDayOf } from "@/lib/dispatch/day";
import { DISPATCH } from "@/lib/dispatch/limits";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTasks, canManageSettings, canOpenDispatch } from "@/lib/permissions";
import { dateParam } from "@/lib/search-params";
import { requireCapability } from "@/lib/session";
import { formatDateTime, formatTimeOnDay } from "@/lib/time";
import { switchDispatch } from "./actions";
import { RunButton } from "./run-button";

const t = messages.dispatch;
const card = "flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-4";

type LogRow = Awaited<ReturnType<typeof listDispatchLog>>[number];

function reasonText({ reason, detail }: LogRow): string {
  const data = (detail ?? {}) as { conflicts?: ConflictKind[]; before?: number; after?: number; for?: string };
  if (reason === "CONFLICT" && data.conflicts) return fmt(t.reasons.CONFLICT, { list: data.conflicts.map((kind) => messages.board.conflicts[kind]).join(", ") });
  if (reason === "BALANCE") return fmt(t.reasons.BALANCE, { before: Math.round(data.before ?? 0), after: Math.round(data.after ?? 0) });
  return fmt(t.reasons[reason], { list: "", label: data.for ?? "" });
}

export default async function DispatchPage(props: PageProps<"/dispatch">) {
  const user = await requireCapability(canOpenDispatch);
  const now = new Date();
  const today = dispatchDayOf(now);
  const { date: dateValue } = await props.searchParams;
  const date = dateValue ? dateParam(dateValue) : today;
  const [state, { coverage, open, names }, log] = await Promise.all([getDispatchState(), getDispatchDay(date, now), listDispatchLog(date)]);
  const duties = coverage.duties.filter((duty) => duty.ratio !== null).sort((a, b) => b.ratio! - a.ratio! || (names.get(a.agentId) ?? "").localeCompare(names.get(b.agentId) ?? "", "hu"));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <p className="max-w-3xl text-sm text-neutral-600">{fmt(t.intro, { minutes: DISPATCH.roundMinutes })}</p>
      </div>

      <section className={card}>
        <h2 className="flex items-center gap-2 font-semibold">
          {t.state}
          <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${state.enabled ? "bg-emerald-50 text-emerald-800" : "bg-neutral-100 text-neutral-600"}`}>{state.enabled ? t.on : t.off}</span>
        </h2>
        <p className="text-sm text-neutral-700">
          {state.lastRunAt ? fmt(t.lastRun, { time: formatDateTime(state.lastRunAt), changes: state.lastChanges, open: state.lastOpen.length }) : t.neverRun}
        </p>
        {state.lastErrorAt && <p className="text-sm font-medium text-red-700">{fmt(t.lastError, { time: formatDateTime(state.lastErrorAt) })}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {canManageSettings(user) && <RowButton action={switchDispatch.bind(null, !state.enabled)} label={state.enabled ? t.turnOff : t.turnOn} confirm={state.enabled ? undefined : t.confirmOn} />}
          {canAssignTasks(user) && <RunButton />}
        </div>
      </section>

      <DateNav basePath="/dispatch" date={date} today={today} />

      {date === today && state.lastRunAt && (
        <section className={card}>
          <h2 className="font-semibold">{t.open.title}</h2>
          {open.length === 0 ? (
            <p className="text-sm text-neutral-600">{t.open.none}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-neutral-100 text-sm">
              {open.map((row) => (
                <li key={row.windowId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="tabular-nums">
                    {formatTimeOnDay(row.start, date)}–{formatTimeOnDay(row.end, date)}
                  </span>
                  <Link href={`/board?date=${date}`} className="font-medium text-sky-700 hover:underline">
                    {row.label}
                  </Link>
                  <span className="rounded bg-orange-100 px-1.5 text-orange-900">{t.open.reasons[row.reason]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={card}>
        <h2 className="font-semibold">{t.coverage.title}</h2>
        {duties.length === 0 ? (
          <p className="text-sm text-neutral-600">{t.coverage.none}</p>
        ) : (
          <>
            <p className="text-sm text-neutral-700">{fmt(t.coverage.summary, { target: Math.round(coverage.target * 100), spread: Math.round(coverage.spread) })}</p>
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {duties.map((duty) => {
                const level = loadLevel(duty.ratio);
                return (
                  <li key={duty.dutyId} className="flex items-baseline justify-between gap-2 border-b border-neutral-100 py-1">
                    <span className="truncate">{names.get(duty.agentId)}</span>
                    <span className={`whitespace-nowrap tabular-nums ${level === "OVERLOADED" ? "font-semibold text-red-700" : level === "IDLE" ? "text-orange-700" : ""}`}>
                      {Math.round(duty.ratio! * 100)}%{level && ` · ${t.coverage.levels[level]}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold">{t.history.title}</h2>
        {log.length === 0 ? (
          <p className="text-sm text-neutral-600">{t.history.none}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-neutral-100 text-sm">
            {log.map((row) => (
              <li key={row.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5">
                <span className="text-neutral-500 tabular-nums">{formatTimeOnDay(row.createdAt, date)}</span>
                <span className="font-medium">
                  {row.label}
                  {row.part !== "WHOLE" && !row.placeId && ` · ${t.parts[row.part]}`}
                  {row.windowStart && ` · ${formatTimeOnDay(row.windowStart, date)}`}
                </span>
                <span>
                  {row.fromAgent?.name ?? messages.board.unassigned} → {row.toAgent?.name ?? messages.board.unassigned}
                </span>
                <span className="text-neutral-600">{reasonText(row)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

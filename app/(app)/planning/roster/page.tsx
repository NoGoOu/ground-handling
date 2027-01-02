import Link from "next/link";
import { publishPeriod } from "@/app/(app)/shifts/actions";
import { PublishForm } from "@/app/(app)/shifts/publish-form";
import { RowButton } from "@/components/row-button";
import { monthStates, type MonthNotes } from "@/lib/data/roster-maker";
import { loadMonthOverview, type MonthOverview } from "@/lib/data/roster-overview";
import { getRosterSettings, type RosterSwitch } from "@/lib/data/roster-settings";
import { takeBackPreview } from "@/lib/data/take-back";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { takeBackAllowed } from "@/lib/ops/config";
import { canPlan, canPublishRoster } from "@/lib/permissions";
import { addMonths } from "@/lib/qualifications";
import { monthOf, monthRange, nextStep, publishTooLate, type MonthState } from "@/lib/rostering/schedule";
import type { Blocker } from "@/lib/rostering/assign";
import { DAYPARTS } from "@/lib/rostering/settings";
import { requireCapability } from "@/lib/session";
import { addDays, formatDateTime, formatDayShort, formatTime, formatTimeOnDay, parseLocalDate, toLocalDate } from "@/lib/time";
import { giveBack, runNow, switchMonthly, takeBack } from "./actions";
import { DAYPART_COLORS, LEAVE_COLOR, OFF_RHYTHM, OverviewTable, TRAINING_COLOR } from "./overview-table";
import { RunButton } from "./run-button";

// The monthly overview of the roster maker (docs/spec/beosztas-keszito.md, "Felület").

const t = messages.rosterMaker;
const reasonText = (reason: string) => ({ ...t.blockers, ...t.rules })[reason as Blocker] ?? reason;

function MonthNav({ month }: { month: string }) {
  const href = (step: number) => `/planning/roster?month=${monthOf(addMonths(`${month}-01`, step))}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={href(-1)} className="btn btn-secondary">
        {t.previousMonth}
      </Link>
      <form action="/planning/roster" className="flex items-center gap-2">
        <label className="sr-only" htmlFor="month">
          {t.month}
        </label>
        <input id="month" type="month" name="month" defaultValue={month} className="input w-auto py-1.5" />
        <button type="submit" className="btn btn-secondary">
          {messages.dateNav.show}
        </button>
      </form>
      <Link href={href(1)} className="btn btn-secondary">
        {t.nextMonth}
      </Link>
    </div>
  );
}

function MonthlyRun({ monthly, states, now, maySwitch }: { monthly: RosterSwitch; states: ReadonlyMap<string, MonthState>; now: Date; maySwitch: boolean }) {
  const next = nextStep(now, states);
  const m = t.monthly;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        {m.title}
        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${monthly.enabled ? "bg-emerald-50 text-emerald-800" : "bg-neutral-100 text-neutral-600"}`}>
          {monthly.enabled ? m.on : m.off}
        </span>
      </h2>
      <p className="text-sm text-neutral-600">{monthly.enabled ? fmt(m.next[next.step], { month: next.month, time: formatDateTime(next.at) }) : m.offHint}</p>
      {monthly.lastErrorAt && <p className="text-sm font-medium text-red-700">{fmt(m.lastError, { time: formatDateTime(monthly.lastErrorAt) })}</p>}
      {maySwitch && (
        <div>
          <RowButton action={switchMonthly.bind(null, !monthly.enabled)} label={monthly.enabled ? m.turnOff : m.turnOn} confirm={monthly.enabled ? undefined : m.confirmOn} />
        </div>
      )}
    </section>
  );
}

function Legend() {
  const box = "rounded px-1.5 py-0.5";
  return (
    <p className="flex flex-wrap gap-2 text-xs">
      {DAYPARTS.map((part) => (
        <span key={part} className={`${box} ${DAYPART_COLORS[part]}`}>
          {t.dayparts[part]}
        </span>
      ))}
      <span className={`${box} ${TRAINING_COLOR}`}>{t.legend.training}</span>
      <span className={`${box} ${LEAVE_COLOR}`}>{t.legend.leave}</span>
      <span className={`${box} ${OFF_RHYTHM}`}>{t.legend.offRhythm}</span>
      <span className={`${box} text-red-700`}>⚠ {t.legend.problem}</span>
    </p>
  );
}

function Unnamed({ overview }: { overview: MonthOverview }) {
  const u = t.unnamed;
  const missing = overview.days.filter((day) => day.minimumMissing);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{u.title}</h2>
      {missing.length > 0 && (
        <p role="alert" className="rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white">
          {fmt(u.minimumMissing, { days: missing.map((day) => formatDayShort(day.day)).join(", ") })}
        </p>
      )}
      {overview.unnamed.length === 0 ? (
        <p className="text-sm text-neutral-600">{u.none}</p>
      ) : (
        <div className="max-h-96 overflow-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600 uppercase">
              <tr>
                {Object.values(u.columns).map((label) => (
                  <th key={label} className="px-3 py-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {overview.unnamed.map((slot) => (
                <tr key={slot.id}>
                  <td className="px-3 py-1.5 whitespace-nowrap">{formatDayShort(slot.day)}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">
                    {formatTime(slot.start)}–{formatTimeOnDay(slot.end, slot.day)}
                  </td>
                  <td className={`px-3 py-1.5 ${slot.kind === "MINIMUM" ? "font-semibold text-red-700" : ""}`}>{u.kinds[slot.kind]}</td>
                  <td className="px-3 py-1.5">{slot.requires.join(", ")}</td>
                  <td className="px-3 py-1.5 text-neutral-600">{slot.reasons.map((r) => fmt(u.reason, { reason: reasonText(r.reason), count: r.count })).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Notes({ overview, notes }: { overview: MonthOverview; notes: MonthNotes }) {
  const nameOf = new Map(overview.rows.map((row) => [row.id, row.name]));
  const skipped = Map.groupBy(notes.skipped, (s) => `${s.personId} ${s.reason}`);
  // Who has the settings since then is not told any more.
  const without = overview.rows.filter((row) => !row.summary && notes.withoutSettings.includes(row.id));
  if (notes.unplaced.length + skipped.size + without.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 text-sm">
      <h2 className="text-base font-semibold">{t.notes.title}</h2>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        {notes.unplaced.map((u) => (
          <li key={`${u.personId} ${u.trainingIds.join()}`}>
            {fmt(t.notes.unplaced, {
              name: nameOf.get(u.personId) ?? "?",
              trainings: u.trainingIds.map((id) => overview.trainingNames.get(id) ?? "?").join(", "),
              day: u.validUntil,
            })}
          </li>
        ))}
        {[...skipped].map(([key, days]) => (
          <li key={key}>
            {fmt(t.notes.skipped, { name: nameOf.get(days[0].personId) ?? "?", reason: reasonText(days[0].reason), days: days.map((d) => formatDayShort(d.day)).join(", ") })}
          </li>
        ))}
        {without.length > 0 && (
          <li>
            {t.notes.withoutSettings}{" "}
            {without.map((row) => (
              <Link key={row.id} href={`/planning/roster/people/${row.id}`} className="mr-2 text-sky-700 hover:underline">
                {row.name}
              </Link>
            ))}
          </li>
        )}
      </ul>
    </section>
  );
}

export default async function RosterMonthPage(props: PageProps<"/planning/roster">) {
  const user = await requireCapability(canPlan);
  const { month: value } = await props.searchParams;
  const now = new Date();
  const today = toLocalDate(now);
  const next = monthOf(addMonths(`${monthOf(today)}-01`, 1));
  const month = typeof value === "string" && /^\d{4}-\d{2}$/.test(value) && parseLocalDate(`${value}-01`) ? value : next;
  const { first, last } = monthRange(month);
  // Only in the test: in production a published roster stays locked.
  const mayTakeBack = takeBackAllowed(process.env) && canPublishRoster(user) && last > today;
  const [overview, { monthly }, states, ahead] = await Promise.all([
    loadMonthOverview(month),
    getRosterSettings(),
    monthStates(),
    mayTakeBack ? takeBackPreview(month, now) : null,
  ]);
  const hand = overview.days.filter((day) => day.state === "HAND" && day.day > today);
  // The first day a run would write.
  const firstOpen = overview.days.find((day) => day.day > today && (day.state === "MADE" || day.state === "NONE"))?.day;
  const publishable = overview.days.some((day) => day.state !== "PUBLISHED");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/planning" className="text-sm text-sky-700 hover:underline">
          {t.back}
        </Link>
        <Link href="/planning/roster/settings" className="ml-auto text-sm text-sky-700 hover:underline">
          {t.settingsLink}
        </Link>
      </div>
      <h1 className="text-2xl font-bold">
        {t.title}: {month}
      </h1>
      <p className="max-w-3xl text-sm text-neutral-600">{t.intro}</p>
      <MonthNav month={month} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-4">
          <h2 className="font-semibold">{month}</h2>
          <p className="text-sm text-neutral-600">
            {overview.made ? fmt(t.run.made, { time: formatDateTime(overview.made.at), name: overview.made.by ?? t.system }) : t.run.never}
          </p>
          {last > today && (
            <RunButton key={month} action={runNow.bind(null, month)} confirm={fmt(firstOpen && publishTooLate(firstOpen, now) ? t.run.confirmLate : t.run.confirm, { month })} />
          )}
        </section>
        <MonthlyRun monthly={monthly} states={states} now={now} maySwitch={canPublishRoster(user)} />
      </div>

      <Legend />
      <OverviewTable overview={overview} today={today} />
      <Unnamed overview={overview} />
      {overview.notes && <Notes overview={overview} notes={overview.notes} />}

      {hand.length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <h2 className="text-base font-semibold">{t.hand.title}</h2>
          <p className="text-neutral-600">{t.hand.hint}</p>
          <ul className="flex flex-col gap-1">
            {hand.map(({ day }) => (
              <li key={day} className="flex flex-wrap items-center gap-3">
                <span className="tabular-nums">{day}</span>
                <RowButton action={giveBack.bind(null, day)} label={t.hand.giveBack} confirm={t.hand.confirm} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {canPublishRoster(user) && publishable && last > today && (
        <PublishForm key={`publish ${month}`} action={publishPeriod} defaultStart={first > today ? first : addDays(today, 1)} defaultEnd={last} />
      )}

      {ahead && (
        <section className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-4 text-sm">
          <h2 className="text-base font-semibold">{t.takeBack.title}</h2>
          <p className="max-w-3xl text-neutral-600">{ahead.days.length > 0 ? t.takeBack.hint : t.takeBack.none}</p>
          <RunButton
            key={`take back ${month}`}
            action={takeBack.bind(null, month)}
            labels={t.takeBack}
            confirm={ahead.days.length > 0 ? fmt(t.takeBack.confirm, { days: ahead.days.length, first: ahead.days[0], last: ahead.days.at(-1)!, shifts: ahead.shifts }) : null}
          />
        </section>
      )}
    </div>
  );
}

import Link from "next/link";
import type { MonthOverview, OverviewCell, OverviewDay, OverviewRow } from "@/lib/data/roster-overview";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import type { Daypart } from "@/lib/rostering/settings";
import { formatTime, formatTimeOnDay, weekdayIndex } from "@/lib/time";

// Person × day (docs/tervek/beosztas-keszito.md, "Felület"): the shifts
// coloured by the part of the day, with the TRN days, the leave and what
// differs from the rhythm marked.

const t = messages.rosterMaker;
const c = t.table;

export const DAYPART_COLORS: Record<Daypart, string> = {
  MORNING: "bg-amber-100 text-amber-900",
  DAYTIME: "bg-sky-100 text-sky-900",
  AFTERNOON: "bg-orange-200 text-orange-950",
  NIGHT: "bg-indigo-800 text-white",
};
export const TRAINING_COLOR = "bg-violet-200 text-violet-950";
export const LEAVE_COLOR = "bg-neutral-200 text-neutral-600";
export const OFF_RHYTHM = "ring-2 ring-red-500 ring-inset";

const hoursText = (minutes: number) => String(Math.round(minutes / 6) / 10).replace(".", ",");

function Cell({ row, day }: { row: OverviewRow; day: OverviewDay }) {
  const shifts = row.cells.get(day.day) ?? [];
  const leave = row.leaveDays.has(day.day);
  if (shifts.length === 0) {
    return leave ? (
      <span title={fmt(c.cellLeave, { day: day.day })} className={`block rounded px-1 py-0.5 ${LEAVE_COLOR}`}>
        {c.leaveShort}
      </span>
    ) : (
      <span className="block px-1 py-0.5 text-neutral-300">·</span>
    );
  }
  const off = row.summary?.offRhythm.includes(day.day) ?? false;
  return shifts.map((shift: OverviewCell) => {
    const text = fmt(c.cell, { day: day.day, time: `${formatTime(shift.start)}–${formatTimeOnDay(shift.end, day.day)}` });
    return (
      <span
        key={shift.start.getTime()}
        title={off ? fmt(c.cellOff, { text }) : text}
        className={`block rounded px-1 py-0.5 ${shift.training ? TRAINING_COLOR : DAYPART_COLORS[shift.daypart]} ${off ? OFF_RHYTHM : ""}`}
      >
        {shift.training ? c.trainingShort : formatTime(shift.start)}
      </span>
    );
  });
}

function Hours({ row }: { row: OverviewRow }) {
  if (!row.summary) return <span title={c.noSettings}>–</span>;
  const { plannedMinutes, targetMinutes } = row.summary;
  const missing = targetMinutes - plannedMinutes;
  // Under half an hour nothing is missing worth telling.
  const text = missing >= 30 ? fmt(c.missing, { hours: hoursText(missing) }) : missing <= -30 ? fmt(c.over, { hours: hoursText(-missing) }) : undefined;
  return (
    <span title={text} className={text ? "font-medium text-orange-700" : "text-emerald-700"}>
      {hoursText(plannedMinutes)}/{hoursText(targetMinutes)}
    </span>
  );
}

const head = "border-b border-neutral-200 bg-neutral-50 px-1 py-1.5";
const sticky = "sticky left-0 z-10 border-r border-neutral-200";

function SummaryRow({ label, days, value }: { label: string; days: OverviewDay[]; value: (day: OverviewDay) => { text: string; className?: string } }) {
  return (
    <tr className="bg-neutral-50">
      <th scope="row" className={`${sticky} bg-neutral-50 px-2 py-1 text-left font-medium`}>
        {label}
      </th>
      <td colSpan={3} />
      {days.map((day) => {
        const { text, className } = value(day);
        return (
          <td key={day.day} className={`px-1 py-1 text-center ${className ?? ""}`}>
            {text}
          </td>
        );
      })}
    </tr>
  );
}

export function OverviewTable({ overview, today }: { overview: MonthOverview; today: string }) {
  const { days, rows } = overview;
  return (
    <div className="max-h-[75vh] overflow-auto rounded-xl border border-neutral-200 bg-white">
      <table className="w-full border-separate border-spacing-0 text-xs tabular-nums">
        <thead className="sticky top-0 z-20 text-neutral-600">
          <tr>
            <th className={`${head} ${sticky} z-30 px-2 text-left`}>{c.agent}</th>
            <th className={head} title={c.hoursHint}>
              {c.hours}
            </th>
            <th className={head} title={c.preferenceHint}>
              {c.preference}
            </th>
            <th className={head} title={c.offRhythmHint}>
              {c.offRhythm}
            </th>
            {days.map((day) => {
              const weekday = weekdayIndex(day.day);
              const source = day.sourceDay ? fmt(c.sourceDay, { day: day.sourceDay }) : day.state === "MADE" ? c.noSource : undefined;
              return (
                <th key={day.day} title={source} className={`${head} min-w-11 ${weekday >= 5 ? "bg-neutral-200" : ""} ${day.day === today ? "text-sky-800" : ""}`}>
                  {Number(day.day.slice(8))}
                  <span className="block font-normal">{messages.roster.weekdays[weekday]}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&>tr>td]:border-b [&>tr>td]:border-neutral-100 [&>tr>th]:border-b [&>tr>th]:border-neutral-100">
          <SummaryRow label={c.positions} days={days} value={(day) => ({ text: day.positions === null ? "–" : String(day.positions) })} />
          <SummaryRow label={c.people} days={days} value={(day) => ({ text: String(day.people) })} />
          <SummaryRow label={c.training} days={days} value={(day) => ({ text: day.training ? String(day.training) : "" })} />
          <SummaryRow
            label={c.unnamed}
            days={days}
            value={(day) =>
              day.unnamed === 0
                ? { text: "" }
                : { text: String(day.unnamed), className: day.minimumMissing ? "bg-red-600 font-bold text-white" : "bg-red-100 font-semibold text-red-800" }
            }
          />
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className={`${sticky} bg-white px-2 py-1 text-left font-medium whitespace-nowrap`}>
                <Link href={`/planning/roster/people/${row.id}`} className="hover:underline">
                  {row.name}
                </Link>
                {row.summary && row.summary.problems.length > 0 && (
                  <span title={row.summary.problems.map((p) => `${p.day}: ${t.rules[p.rule]}`).join("\n")} className="ml-1 text-red-700">
                    ⚠
                  </span>
                )}
                {row.team && <span className="block text-[0.65rem] font-normal text-neutral-500">{row.team}</span>}
              </th>
              <td className="px-1.5 text-right whitespace-nowrap">
                <Hours row={row} />
              </td>
              <td className="px-1 text-center whitespace-nowrap">{row.summary?.preference && `${row.summary.preference.met}/${row.summary.preference.of}`}</td>
              <td className="px-1 text-center">{row.summary && row.summary.offRhythm.length > 0 && row.summary.offRhythm.length}</td>
              {days.map((day) => (
                <td key={day.day} className={`p-0.5 text-center ${weekdayIndex(day.day) >= 5 ? "bg-neutral-50" : ""}`}>
                  <Link prefetch={false} href={`/shifts/${row.id}/${day.day}`} className="flex flex-col gap-0.5">
                    <Cell row={row} day={day} />
                  </Link>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

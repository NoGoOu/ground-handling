"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { NowLine, useNow } from "@/components/now-line";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { DEFAULT_COLOR, actualBar, isRunning, windowRange, type TaskTimelineData } from "@/lib/timeline/display";
import { rulerTicks } from "@/lib/timeline/ruler";
import type { PlannedSegment, WindowSegments } from "@/lib/timeline/segments";
import { formatTime, formatTimeOnDay, toLocalDate } from "@/lib/time";
import type { TimeWindow } from "@/lib/turnaround";

// The segments of one flight's task on the clock (docs/tervek/feladat-idovonal.md,
// "Hol látszik"): what is planned, and under it what is recorded.

const t = messages.timeline;
const LABEL = "w-32 shrink-0 sm:w-48";
const WIDE = "(min-width: 640px)";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Closed on a phone until it is opened: there the milestones have to be at hand. */
function useOpen() {
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? wide;
  return { open, className: chosen === null ? "hidden sm:flex" : chosen ? "flex" : "hidden", toggle: () => setChosen(!open) };
}

/** Setting a segment, on the task page only. */
interface Picking {
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Shown under the row of the selected segment. */
  sheet: ReactNode;
}

/** One occupancy window with its segments, on a scale of its own. */
function WindowTimeline({ data, shown, day, picking }: { data: TaskTimelineData; shown: WindowSegments; day: string; picking?: Picking }) {
  const { completed, arrivalAnchor, departureAnchor } = data;
  const now = useNow();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const range = windowRange(shown);
  const { start, end } = range;
  const percent = (time: Date) => Math.min(100, Math.max(0, ((+time - +start) / (+end - +start)) * 100));
  const place = (bar: TimeWindow) => ({ left: `${percent(bar.start)}%`, width: `${percent(bar.end) - percent(bar.start)}%` });
  /** The date is told once: at the end only when it is not the start's. */
  const span = (from: Date, to: Date, { fixedStart, fixedEnd } = { fixedStart: false, fixedEnd: false }) =>
    `${fixedStart ? "📌" : ""}${formatTimeOnDay(from, day)} → ${fixedEnd ? "📌" : ""}${formatTimeOnDay(to, toLocalDate(from))}`;
  const all = shown.segments.flatMap((s) => [s, ...s.parts]);
  const named = (flagged: (s: PlannedSegment) => boolean) => all.filter(flagged).map((s) => s.name).join(", ");
  const warnings = [
    { text: t.shown.reversed, names: named((s) => s.reversed) },
    { text: t.shown.outside, names: named((s) => s.outside) },
  ].filter(({ names }) => names);

  const anchors = [
    { key: "ARR", at: arrivalAnchor, className: "bg-emerald-700" },
    { key: "DEP", at: departureAnchor, className: "bg-red-700" },
  ].filter((anchor): anchor is typeof anchor & { at: Date } => !!anchor.at && anchor.at >= start && anchor.at <= end);
  const ticks = rulerTicks({ arrivalAnchor, departureAnchor }, start, end, "clock").filter(({ at }) => !anchors.some((anchor) => +anchor.at === +at));

  const row = (segment: PlannedSegment, part: boolean) => {
    const folded = closed.has(segment.id);
    // An end set by the clock is marked.
    const planned = span(segment.start, segment.end, segment);
    const running = isRunning(segment, completed);
    const bar = actualBar(segment, new Date(now ?? +(segment.actualStart ?? start)), completed);
    const { actualStart: from, actualEnd: to } = segment;
    const actual =
      bar &&
      fmt(t.shown.actual, {
        time: from && to ? span(from, to) : `${from ? formatTimeOnDay(from, day) : "–"} → ${to ? formatTimeOnDay(to, day) : running ? t.shown.running : "–"}`,
      });
    const title = [segment.name, planned, actual].filter(Boolean).join(" · ");
    const flagged = segment.reversed || segment.outside;
    const chosen = picking?.selected === segment.id;
    const pick = picking && (() => picking.onSelect(chosen ? null : segment.id));
    const text = (
      <>
        <span className="w-full truncate text-sm font-medium text-neutral-900">
          {flagged && <span className="mr-1 text-orange-700">⚠</span>}
          {segment.name}
        </span>
        <span className="w-full truncate text-xs text-neutral-600 tabular-nums">{planned}</span>
        {actual && <span className="text-xs text-emerald-800 tabular-nums">{actual}</span>}
      </>
    );
    const textClass = `flex min-w-0 flex-1 flex-col justify-center py-1 pr-2 text-left leading-tight ${part ? "pl-6" : ""}`;
    return (
      <li key={segment.id} className={`border-t border-neutral-100 ${chosen ? "bg-sky-50/70" : ""}`}>
        <div className="flex items-stretch">
          <div className={`${LABEL} flex items-stretch`}>
            {segment.parts.length > 0 && (
              <button
                type="button"
                aria-expanded={!folded}
                aria-label={fmt(folded ? t.unfold : t.fold, { name: segment.name })}
                onClick={() => {
                  const next = new Set(closed);
                  if (!next.delete(segment.id)) next.add(segment.id);
                  setClosed(next);
                }}
                className="-ml-1 w-7 shrink-0 text-neutral-600 hover:text-neutral-900"
              >
                {folded ? "▸" : "▾"}
              </button>
            )}
            {pick ? (
              <button type="button" aria-expanded={chosen} title={fmt(t.own.set, { name: segment.name })} onClick={pick} className={textClass}>
                {text}
              </button>
            ) : (
              <div className={textClass}>{text}</div>
            )}
          </div>
          {/* The button beside it does the same from the keyboard. */}
          <div className={`relative min-h-10 flex-1 ${pick ? "cursor-pointer" : ""}`} title={title} onClick={pick}>
            <div
              style={{ ...place(segment), backgroundColor: segment.color ?? DEFAULT_COLOR }}
              className={`absolute top-1.5 min-w-1 rounded border ${flagged ? "border-dashed border-orange-500" : "border-neutral-400"} ${segment.fixedStart ? "border-l-4 border-l-neutral-800" : ""} ${segment.fixedEnd ? "border-r-4 border-r-neutral-800" : ""} ${bar ? "bottom-1/2" : "bottom-1.5"}`}
            />
            {bar && (
              <div
                style={place(bar)}
                className={`absolute top-1/2 bottom-1.5 min-w-1 rounded border border-emerald-800 bg-emerald-600 ${running ? "rounded-r-none border-r-4 border-dashed" : ""}`}
              />
            )}
          </div>
        </div>
        {chosen && <div className="relative z-20 pb-3">{picking?.sheet}</div>}
      </li>
    );
  };

  return (
    <div>
      <div className="relative">
        {/* The ruler and the anchors, behind the rows. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex">
          <div className={LABEL} />
          <div className="relative flex-1">
            {ticks.map(({ at }, index) => (
              <div key={+at} className="absolute inset-y-0 w-px bg-neutral-100" style={{ left: `${percent(at)}%` }}>
                {/* On a phone there is room for every second one. */}
                <span className={`absolute top-5 -translate-x-1/2 text-[10px] whitespace-nowrap text-neutral-500 ${index % 2 ? "hidden sm:inline" : ""}`}>{formatTime(at)}</span>
              </div>
            ))}
            {anchors.map(({ key, at, className }) => (
              <div key={key} className={`absolute inset-y-0 z-10 w-0.5 ${className}`} style={{ left: `${percent(at)}%` }}>
                <span className={`absolute top-0 -translate-x-1/2 rounded px-1 text-[10px] font-semibold whitespace-nowrap text-white ${className}`}>
                  {key} {formatTime(at)}
                </span>
              </div>
            ))}
            <NowLine startMs={+start} endMs={+end} />
          </div>
        </div>
        <div className="relative pt-10">
          <div className="flex items-stretch">
            <span className={`${LABEL} flex flex-col justify-center py-1 pr-2 text-sm font-semibold`}>
              {data.windows.length > 1 ? t.shown.windowTitle[shown.window.part] : t.window}
            </span>
            <div className="relative h-9 flex-1">
              <div style={place(shown.window)} className="absolute inset-y-1.5 flex items-center justify-between overflow-hidden rounded bg-neutral-700 px-1.5 text-[11px] text-white tabular-nums">
                <span>{formatTimeOnDay(shown.window.start, day)}</span>
                <span>{formatTimeOnDay(shown.window.end, toLocalDate(shown.window.start))}</span>
              </div>
            </div>
          </div>
          <ul>{shown.segments.flatMap((s) => [row(s, false), ...(closed.has(s.id) ? [] : s.parts.map((p) => row(p, true)))])}</ul>
        </div>
      </div>
      {warnings.map(({ text, names }) => (
        <p key={text} className="border-t border-neutral-100 pt-1 text-sm text-orange-700">
          ⚠ {fmt(text, { names })}
        </p>
      ))}
    </div>
  );
}

/** Every window of the data, one under the other. */
export function TimelineWindows({ data, day, picking }: { data: TaskTimelineData; day: string; picking?: Picking }) {
  const fixed = data.windows.some((w) => w.segments.flatMap((s) => [s, ...s.parts]).some((s) => s.fixedStart || s.fixedEnd));
  return (
    <>
      {data.windows.map((shown) => (
        <WindowTimeline key={shown.window.part} data={data} shown={shown} day={day} picking={picking} />
      ))}
      <p className="text-xs text-neutral-600">
        {t.shown.hint}
        {fixed && ` ${t.shown.fixedHint}`}
        {picking && ` ${t.own.hint}`}
      </p>
    </>
  );
}

/** The timeline as a section of the task page. */
export function TaskTimeline({ data, day, picking, children }: { data: TaskTimelineData; day: string; picking?: Picking; children?: ReactNode }) {
  const { open, className, toggle } = useOpen();
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-4">
      <h2 className="font-semibold">
        <button type="button" aria-expanded={open} aria-label={open ? t.shown.hide : t.shown.show} onClick={toggle} className="flex w-full items-center justify-between gap-2 text-left">
          {t.title}
          <span aria-hidden="true" className="text-neutral-500">
            {open ? "▾" : "▸"}
          </span>
        </button>
      </h2>
      <div className={`${className} flex-col gap-4`}>
        <TimelineWindows data={data} day={day} picking={picking} />
        {children}
      </div>
    </section>
  );
}

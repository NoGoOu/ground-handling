"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { limitDrag, moveSegment, resizeSegment } from "@/lib/timeline/edit";
import { rulerTicks } from "@/lib/timeline/ruler";
import type { PlannedSegment, WindowSegments } from "@/lib/timeline/segments";
import type { SourceSegment } from "@/lib/timeline/source";
import { formatClock, formatSpan, type TimeForm } from "@/lib/timeline/time-text";
import { addMinutes, type Timeline } from "@/lib/turnaround";

const t = messages.timeline;
const DEFAULT_COLOR = "#bae6fd";
/** Room on both sides of the windows. */
const MARGIN_MINUTES = 5;
const LABEL = "w-28 shrink-0 sm:w-44";

/** The windows of the sample flight, and a row for each segment. */
export function TimelineView({ timeline, windows, segments, form, selected, added, readOnly, onSelect, onSegments, onRemove, children }: {
  timeline: Timeline;
  windows: readonly WindowSegments[];
  segments: readonly SourceSegment[];
  form: TimeForm;
  selected: string | null;
  /** The segment added last: it is brought into view. */
  added: string | null;
  readOnly: boolean;
  onSelect: (id: string | null) => void;
  onSegments: (segments: SourceSegment[]) => void;
  onRemove: (id: string) => void;
  /** Shown under the row of the selected segment. */
  children?: ReactNode;
}) {
  const start = addMinutes(windows[0].window.start, -MARGIN_MINUTES);
  const end = addMinutes(windows[windows.length - 1].window.end, MARGIN_MINUTES);
  const percent = (time: Date) => ((+time - +start) / (+end - +start)) * 100;
  const span = (range: { start: Date; end: Date }) => ({ left: `${percent(range.start)}%`, width: `${percent(range.end) - percent(range.start)}%` });
  const byId = new Map(segments.map((s) => [s.id, s]));

  // A key can move a row past another, which takes the focus off its bar.
  const list = useRef<HTMLDivElement>(null);
  const refocus = useRef<string | null>(null);
  const focusBar = (id: string) => list.current?.querySelector<HTMLElement>(`[data-bar="${CSS.escape(id)}"]`)?.focus();
  useEffect(() => {
    if (refocus.current) focusBar(refocus.current);
    refocus.current = null;
  });
  useEffect(() => {
    if (added) focusBar(added);
  }, [added]);

  const onKeyDown = (event: KeyboardEvent, segment: SourceSegment, window: WindowSegments["window"]) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(segment.id);
    } else if (event.key === "Escape") {
      onSelect(null);
    } else if (readOnly || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const minutes = limitDrag(timeline, window, segment, event.shiftKey ? "end" : "body", event.key === "ArrowLeft" ? -1 : 1);
      refocus.current = segment.id;
      onSelect(segment.id);
      onSegments(event.shiftKey ? resizeSegment(segments, segment.id, "end", minutes) : moveSegment(segments, segment.id, minutes));
    } else if (event.key === "Delete") {
      event.preventDefault();
      onRemove(segment.id);
    }
  };

  const anchors = [
    { key: "ARR", at: timeline.arrivalAnchor, className: "bg-emerald-600" },
    { key: "DEP", at: timeline.departureAnchor, className: "bg-red-600" },
  ];

  // The anchors have their own labels.
  const ticks = rulerTicks(timeline, start, end, form).filter(({ at }) => !anchors.some((anchor) => +(anchor.at ?? 0) === +at));

  const row = (planned: PlannedSegment, window: WindowSegments["window"]) => {
    const segment = byId.get(planned.id)!;
    const text = formatSpan(timeline, segment, planned, form);
    const flagged = planned.reversed || planned.outside;
    const chosen = selected === planned.id;
    return (
      <div key={planned.id} className={`border-t border-neutral-100 ${chosen ? "bg-sky-50/70" : ""}`}>
        <div className="flex items-stretch">
          <button
            type="button"
            disabled={readOnly}
            aria-expanded={chosen}
            onClick={() => onSelect(chosen ? null : planned.id)}
            className={`${LABEL} flex min-w-0 flex-col justify-center py-1 pr-2 text-left leading-tight`}
          >
            <span className="w-full truncate text-sm font-medium text-neutral-900">
              {flagged && <span className="mr-1 text-orange-700">⚠</span>}
              {planned.name}
            </span>
            <span className="w-full truncate text-xs text-neutral-600">{text}</span>
          </button>
          <div className="relative h-12 flex-1">
            <div
              role="button"
              tabIndex={readOnly ? -1 : 0}
              data-bar={planned.id}
              aria-pressed={chosen}
              aria-disabled={readOnly}
              aria-label={fmt(t.barLabel, { name: planned.name, time: text })}
              title={`${planned.name} · ${text}`}
              onClick={() => !readOnly && onSelect(planned.id)}
              onKeyDown={(event) => onKeyDown(event, segment, window)}
              style={{ ...span(planned), backgroundColor: planned.color ?? DEFAULT_COLOR }}
              className={`absolute inset-y-1.5 min-w-1 scroll-my-24 rounded border outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                chosen ? "border-2 border-sky-700" : flagged ? "border-2 border-dashed border-orange-500" : "border-neutral-400"
              } ${readOnly ? "" : "cursor-pointer"}`}
            />
          </div>
        </div>
        {chosen && <div className="relative z-20 pb-3">{children}</div>}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-3">
      <div className="relative">
        {/* The ruler and the anchors, behind the rows. */}
        <div className="pointer-events-none absolute inset-0 flex">
          <div className={LABEL} />
          <div className="relative flex-1">
            {ticks.map(({ at, label }) => (
              <div key={+at} className="absolute inset-y-0 w-px bg-neutral-100" style={{ left: `${percent(at)}%` }}>
                <span className="absolute top-5 -translate-x-1/2 text-[10px] whitespace-nowrap text-neutral-500">{label}</span>
              </div>
            ))}
            {anchors.map(
              ({ key, at, className }) =>
                at && (
                  <div key={key} className={`absolute inset-y-0 z-10 w-0.5 ${className}`} style={{ left: `${percent(at)}%` }}>
                    <span className={`absolute top-0 -translate-x-1/2 rounded px-1 text-[10px] font-semibold whitespace-nowrap text-white ${className}`}>
                      {key} {formatClock(at)}
                    </span>
                  </div>
                ),
            )}
          </div>
        </div>

        <div ref={list} className="relative pt-10">
          <div className="flex items-stretch">
            <span className={`${LABEL} flex flex-col justify-center py-1 pr-2 text-sm font-semibold`}>{t.window}</span>
            <div className="relative h-10 flex-1">
              {windows.map(({ window }) => (
                <div
                  key={window.part}
                  title={`${formatClock(window.start)}–${formatClock(window.end)}`}
                  style={span(window)}
                  className="absolute inset-y-1.5 flex items-center justify-between overflow-hidden rounded bg-neutral-700 px-1.5 text-[11px] text-white"
                >
                  <span>{formatClock(window.start)}</span>
                  <span>{formatClock(window.end)}</span>
                </div>
              ))}
            </div>
          </div>
          {windows.flatMap(({ window, segments: planned }) => planned.map((s) => row(s, window)))}
          {windows.every((w) => w.segments.length === 0) && <p className="border-t border-neutral-100 py-3 text-sm text-neutral-600">{t.noSegments}</p>}
        </div>
      </div>
    </div>
  );
}

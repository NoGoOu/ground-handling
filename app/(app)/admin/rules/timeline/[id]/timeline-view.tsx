"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canMove, limitDrag, moveEdge, moveSegment, resizeSegment, type Side, type TimelineDraft } from "@/lib/timeline/edit";
import { rulerTicks } from "@/lib/timeline/ruler";
import type { PlannedSegment, WindowSegments } from "@/lib/timeline/segments";
import type { SourceSegment } from "@/lib/timeline/source";
import { formatClock, formatSpan, type TimeForm } from "@/lib/timeline/time-text";
import { addMinutes, type OccupancyWindow, type TimeWindow, type Timeline } from "@/lib/turnaround";
import { useDrag, type Drag } from "./use-drag";

const t = messages.timeline;
const DEFAULT_COLOR = "#bae6fd";
/** Room on both sides of the windows. */
const MARGIN_MINUTES = 5;
const LABEL = "w-28 shrink-0 sm:w-44";

/** The time the view covers. */
export function viewRange(windows: readonly { window: TimeWindow }[]): TimeWindow {
  return { start: addMinutes(windows[0].window.start, -MARGIN_MINUTES), end: addMinutes(windows[windows.length - 1].window.end, MARGIN_MINUTES) };
}

/** What a drag started on: everything as it was then, since the view already shows where it is. */
interface Held {
  draft: TimelineDraft;
  timeline: Timeline;
  window: OccupancyWindow;
  range: TimeWindow;
  minutesPerPixel: number;
  /** Null for the window itself. */
  segment: SourceSegment | null;
  grip: Side | "body";
}

/** Where an end can be taken; it reaches out, so that a short bar has a middle too. */
function Grip({ side }: { side: Side }) {
  return (
    <span
      data-grip={side}
      aria-hidden="true"
      className={`absolute inset-y-0 z-10 flex w-4 cursor-ew-resize touch-pan-y items-center pointer-coarse:w-6 ${side === "start" ? "right-full -mr-1 justify-end" : "left-full -ml-1"}`}
    >
      <span className="pointer-events-none h-1/2 w-1 rounded-full bg-neutral-500" />
    </span>
  );
}

const gripOf = (target: EventTarget): Side | "body" => ((target as HTMLElement).dataset.grip as Side | undefined) ?? "body";

/** The windows of the sample flight, and a row for each segment. */
export function TimelineView({ timeline, windows, draft, lane, form, selected, added, readOnly, onSelect, onPreview, onChange, onRemove, children }: {
  timeline: Timeline;
  windows: readonly WindowSegments[];
  draft: TimelineDraft;
  /** The part of the view the times are measured on. */
  lane: RefObject<HTMLDivElement | null>;
  form: TimeForm;
  selected: string | null;
  /** The segment added last: it is brought into view. */
  added: string | null;
  readOnly: boolean;
  onSelect: (id: string | null) => void;
  /** What a drag would give; null when it is given up. */
  onPreview: (draft: TimelineDraft | null) => void;
  onChange: (draft: TimelineDraft) => void;
  onRemove: (id: string) => void;
  /** Shown under the row of the selected segment. */
  children?: ReactNode;
}) {
  const { segments } = draft;
  // During a drag the view only grows: it would run away from under the pointer.
  const [frozen, setFrozen] = useState<TimeWindow | null>(null);
  const range = viewRange(windows);
  const start = frozen && frozen.start < range.start ? frozen.start : range.start;
  const end = frozen && frozen.end > range.end ? frozen.end : range.end;
  const percent = (time: Date) => ((+time - +start) / (+end - +start)) * 100;
  const span = (range: { start: Date; end: Date }) => ({ left: `${percent(range.start)}%`, width: `${percent(range.end) - percent(range.start)}%` });
  /** The segments whose parts are not shown. */
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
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

  const dragged = ({ draft: from, timeline, window, segment, grip, minutesPerPixel }: Held, { dx }: Drag): TimelineDraft => {
    const minutes = dx * minutesPerPixel;
    if (!segment) return grip === "body" ? from : { ...from, params: moveEdge(from.params, window.part, grip, minutes) };
    const limited = limitDrag(timeline, window, segment, grip, minutes);
    return { ...from, segments: grip === "body" ? moveSegment(from.segments, segment.id, limited) : resizeSegment(from.segments, segment.id, grip, limited) };
  };
  const { start: grab, bind } = useDrag<Held>({
    onMove: (held, drag) => {
      setFrozen(held.range);
      onPreview(dragged(held, drag));
    },
    onDrop: (held, drag) => {
      setFrozen(null);
      onChange(dragged(held, drag));
    },
    onCancel: () => {
      setFrozen(null);
      onPreview(null);
    },
  });
  const onPointerDown = (event: React.PointerEvent, window: OccupancyWindow, segment: SourceSegment | null) => {
    const grip = gripOf(event.target);
    const width = lane.current?.getBoundingClientRect().width;
    if (readOnly || !width || (segment ? grip === "body" && !canMove(segment) : grip === "body")) return;
    grab(event, { draft, timeline, window, range, minutesPerPixel: (+end - +start) / 60_000 / width, segment, grip });
  };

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
      onChange({ ...draft, segments: event.shiftKey ? resizeSegment(segments, segment.id, "end", minutes) : moveSegment(segments, segment.id, minutes) });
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

  const names = new Map(timeline.rows.map(({ milestone }) => [milestone.code, milestone.name]));
  const linkNames = ({ start, end }: SourceSegment) => [start, end].flatMap((side) => (side.milestoneCode && names.get(side.milestoneCode)) || []);
  // The selected part is always shown, e.g. the one just added.
  const isFolded = ({ id, parts }: PlannedSegment) => closed.has(id) && !parts.some((part) => part.id === selected);
  const toggle = (planned: PlannedSegment) => {
    const next = new Set(closed);
    next.delete(planned.id);
    if (!isFolded(planned)) {
      next.add(planned.id);
      if (planned.parts.some((part) => part.id === selected)) onSelect(null);
    }
    setClosed(next);
  };

  const row = (planned: PlannedSegment, window: WindowSegments["window"]) => {
    const part = byId.get(planned.id)!.parentId !== null;
    const folded = isFolded(planned);
    const segment = byId.get(planned.id)!;
    const text = formatSpan(timeline, segment, form);
    const flagged = planned.reversed || planned.outside;
    const chosen = selected === planned.id;
    return (
      <div key={planned.id} className={`border-t border-neutral-100 ${chosen ? "bg-sky-50/70" : ""}`}>
        <div className="flex items-stretch">
          <div className={`${LABEL} flex items-stretch`}>
            {planned.parts.length > 0 && (
              <button
                type="button"
                aria-expanded={!folded}
                aria-label={fmt(folded ? t.unfold : t.fold, { name: planned.name })}
                onClick={() => toggle(planned)}
                className="-ml-1 w-7 shrink-0 text-neutral-600 hover:text-neutral-900"
              >
                {folded ? "▸" : "▾"}
              </button>
            )}
            <button
              type="button"
              disabled={readOnly}
              aria-expanded={chosen}
              onClick={() => onSelect(chosen ? null : planned.id)}
              className={`flex min-w-0 flex-1 flex-col justify-center py-1 pr-2 text-left leading-tight ${part ? "pl-6" : ""}`}
            >
              <span className="w-full truncate text-sm font-medium text-neutral-900">
                {flagged && <span className="mr-1 text-orange-700">⚠</span>}
                {planned.name}
              </span>
              <span className="w-full truncate text-xs text-neutral-600">{text}</span>
            </button>
          </div>
          <div className={`relative flex-1 ${part ? "h-10" : "h-12"}`}>
            <div
              role="button"
              tabIndex={readOnly ? -1 : 0}
              data-bar={planned.id}
              aria-pressed={chosen}
              aria-disabled={readOnly}
              aria-label={fmt(t.barLabel, { name: planned.name, time: text })}
              title={[planned.name, text, ...linkNames(segment)].join(" · ")}
              {...bind}
              onPointerDown={(event) => onPointerDown(event, window, segment)}
              onClick={() => !readOnly && onSelect(planned.id)}
              onKeyDown={(event) => onKeyDown(event, segment, window)}
              style={{ ...span(planned), backgroundColor: planned.color ?? DEFAULT_COLOR }}
              className={`absolute inset-y-1.5 min-w-1 scroll-my-24 rounded border outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                chosen ? "border-2 border-sky-700" : flagged ? "border-2 border-dashed border-orange-500" : "border-neutral-400"
              } ${readOnly ? "" : canMove(segment) ? "cursor-grab touch-pan-y active:cursor-grabbing" : "cursor-pointer"}`}
            >
              {!readOnly && !segment.start.milestoneCode && <Grip side="start" />}
              {!readOnly && !segment.end.milestoneCode && <Grip side="end" />}
            </div>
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
          <div ref={lane} className="relative flex-1">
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
                  {...bind}
                  onPointerDown={(event) => onPointerDown(event, window, null)}
                  style={span(window)}
                  className="absolute inset-y-1.5 rounded bg-neutral-700 text-[11px] text-white"
                >
                  <div className="flex h-full items-center justify-between overflow-hidden px-1.5">
                    <span>{formatClock(window.start)}</span>
                    <span>{formatClock(window.end)}</span>
                  </div>
                  {!readOnly && <Grip side="start" />}
                  {!readOnly && <Grip side="end" />}
                </div>
              ))}
            </div>
          </div>
          {windows.flatMap(({ window, segments: planned }) => planned.flatMap((s) => [row(s, window), ...(isFolded(s) ? [] : s.parts.map((p) => row(p, window)))]))}
          {windows.every((w) => w.segments.length === 0) && <p className="border-t border-neutral-100 py-3 text-sm text-neutral-600">{t.noSegments}</p>}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { FormField } from "@/components/form-field";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import {
  addPart,
  addSegment,
  arranged,
  casesOf,
  commit,
  copyCase,
  firstFree,
  historyOf,
  redo,
  removeSegment,
  sameDraft,
  sampleTimeline,
  splitGroundMinutes,
  toDefs,
  undo,
  type TimelineDraft,
  type Added,
  type TimelineFrame,
} from "@/lib/timeline/edit";
import { planSegments } from "@/lib/timeline/segments";
import { formatClock, parseClock, type TimeForm } from "@/lib/timeline/time-text";
import { addMinutes, diffMinutes, type FlightKind } from "@/lib/turnaround";
import type { SaveResult } from "./actions";
import { CopyForm, type CopyTarget } from "./copy-form";
import { SegmentSheet, WindowSheet } from "./sheets";
import { TimelineView, viewRange } from "./timeline-view";
import { useDrag, type Drag } from "./use-drag";

const t = messages.timeline;
const NOON = "12:00";
/** How far past the split the slider goes. */
const PAST_SPLIT = 60;

/** What a new segment is made from. */
interface Element {
  name: string;
  color: string | null;
}

/** Asks before leaving the page with unsaved changes, by a link or by the browser. */
function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest?.("a[href]");
      if (link && !window.confirm(t.leave)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);
}

export function TimelineEditor({ frame, opened, elements, targets, save, copy }: {
  frame: TimelineFrame;
  opened: TimelineDraft;
  elements: readonly { id: string; name: string; color: string }[];
  targets: readonly CopyTarget[];
  save: (base: TimelineDraft, draft: TimelineDraft) => Promise<SaveResult>;
  copy: (base: TimelineDraft, targets: string[], withWindows: boolean) => Promise<SaveResult>;
}) {
  const cases = casesOf(frame.parts);
  // What the database has: the draft the page opened with, then the last one saved.
  const [base, setBase] = useState(opened);
  const [history, setHistory] = useState(() => historyOf(opened));
  const [kind, setKind] = useState<FlightKind>(cases[0]);
  const [arrivalText, setArrivalText] = useState(NOON);
  const [ground, setGround] = useState(opened.params.minTurnaroundMinutes);
  const [form, setForm] = useState<TimeForm>("relative");
  const [selected, setSelected] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [saving, startSaving] = useTransition();
  // While something is dragged: what it would give, and the element in the hand.
  const [preview, setPreview] = useState<TimelineDraft | null>(null);
  const [ghost, setGhost] = useState<{ name: string; color: string | null; x: number; y: number } | null>(null);
  const lane = useRef<HTMLDivElement>(null);

  const draft = history.present;
  const dirty = !sameDraft(draft, base);
  useLeaveGuard(dirty);

  const { params, segments } = preview ?? draft;
  const arrival = parseClock(arrivalText) ?? parseClock(NOON)!;
  const timeline = sampleTimeline(frame, params, kind, arrival, ground);
  const windows = planSegments(timeline, toDefs(segments));
  // A long turnaround shows the segments of the other two cases: they are edited there.
  const split = windows.length > 1;
  const current = split ? null : (segments.find((s) => s.id === selected && s.case === kind) ?? null);
  const splitAt = splitGroundMinutes(params);
  const shown = windows.flatMap((w) => w.segments.flatMap((s) => [s, ...s.parts]));

  const change = (next: TimelineDraft) => {
    setPreview(null);
    const tidy = arranged(frame, next);
    if (sameDraft(tidy, draft)) return;
    setHistory(commit(history, tidy));
    setResult(null);
  };
  const setSegments = (next: TimelineDraft["segments"]) => change({ params, segments: next });
  const step = (move: typeof undo) => {
    setHistory(move(history));
    setResult(null);
  };

  /** The draft with the element at a time, or at the first free one. */
  const withNew = ({ name, color }: Element, at?: Date) => {
    const [{ window }] = windows;
    const own = draft.segments.filter((s) => s.case === kind && s.parentId === null);
    return addSegment(draft.segments, { kind, timeline, window, at: at ?? firstFree(timeline, window, own), name, color });
  };
  const show = (made: Added) => {
    setSegments(made.segments);
    setSelected(made.id);
    setAdded(made.id);
  };
  const add = (element: Element, at?: Date) => show(withNew(element, at));
  /** The time under the pointer; null when it is not over the timeline. */
  const timeAt = ({ x, y }: Drag): Date | null => {
    const box = lane.current?.getBoundingClientRect();
    if (!box || x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
    const { start, end } = viewRange(windows);
    return addMinutes(start, Math.round(((x - box.left) / box.width) * diffMinutes(end, start)));
  };
  const palette = useDrag<Element>({
    onMove: (element, drag) => {
      const at = timeAt(drag);
      setGhost({ ...element, x: drag.x, y: drag.y });
      setPreview(at && { params, segments: withNew(element, at).segments });
    },
    onDrop: (element, drag) => {
      const at = timeAt(drag);
      setGhost(null);
      setPreview(null);
      if (at) add(element, at);
    },
    onCancel: () => {
      setGhost(null);
      setPreview(null);
    },
  });
  const paletteButton = (element: Element) => ({
    type: "button" as const,
    ...palette.bind,
    // A finger scrolls the page from here; it adds with a tap.
    onPointerDown: (event: React.PointerEvent) => event.pointerType !== "touch" && palette.start(event, element),
    onClick: () => add(element),
  });
  const remove = (id: string) => {
    setSegments(removeSegment(segments, id));
    setSelected(null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.target as HTMLElement).closest("input, select, textarea")) return;
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "z" || key === "y") {
      event.preventDefault();
      step(key === "y" || event.shiftKey ? redo : undo);
    }
  };

  const onSave = () =>
    startSaving(async () => {
      const saved = draft;
      const outcome = await save(base, saved);
      setResult(outcome);
      if (outcome.ok) setBase(saved);
    });

  return (
    <div onKeyDown={onKeyDown} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-neutral-200 bg-white p-4">
        {cases.length > 1 && (
          <Choice label={t.caseLabel} value={kind} options={cases.map((c) => ({ value: c, label: t.cases[c] }))} onChange={setKind} />
        )}
        <Choice
          label={t.formLabel}
          value={form}
          options={(["relative", "clock"] as const).map((f) => ({ value: f, label: t.forms[f] }))}
          onChange={setForm}
        />
        <div className="w-28">
          <FormField label={t.sampleArrival} error={parseClock(arrivalText) ? undefined : t.errors.clock}>
            <input value={arrivalText} onChange={(event) => setArrivalText(event.target.value)} className="input" inputMode="numeric" />
          </FormField>
        </div>
        {kind === "TURNAROUND" && (
          <div className="min-w-56 flex-1">
            <FormField label={fmt(t.ground, { minutes: ground })} hint={fmt(split ? t.isSplit : t.splitsAt, { minutes: splitAt })}>
              <input
                type="range"
                min={params.minTurnaroundMinutes}
                max={Math.max(splitAt, params.minTurnaroundMinutes) + PAST_SPLIT}
                value={ground}
                onChange={(event) => setGround(Number(event.target.value))}
                className="h-10 w-full accent-sky-700"
              />
            </FormField>
          </div>
        )}
      </div>

      <TimelineView
        timeline={timeline}
        windows={windows}
        draft={{ params, segments }}
        lane={lane}
        form={form}
        selected={current?.id ?? null}
        added={added}
        readOnly={split}
        onSelect={setSelected}
        onPreview={setPreview}
        onChange={change}
        onRemove={remove}
      >
        {current && (
          <SegmentSheet
            key={current.id}
            segment={current}
            timeline={timeline}
            form={form}
            onSegments={setSegments}
            segments={segments}
            frame={frame}
            onAddPart={() => show(addPart(segments, timeline, current, t.newName))}
            onRemove={() => remove(current.id)}
            onClose={() => setSelected(null)}
          />
        )}
      </TimelineView>
      {split && <p className="text-sm text-neutral-700">{t.splitNote}</p>}
      <Warnings names={shown.filter((s) => s.reversed).map((s) => s.name)} text={t.reversed} />
      <Warnings names={shown.filter((s) => s.outside && !s.reversed).map((s) => s.name)} text={t.outside} />

      {!split && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">{t.add}</h2>
          <p className="text-sm text-neutral-600">{t.addHint}</p>
          <div className="flex flex-wrap gap-2">
            {elements.map((element) => (
              <button
                key={element.id}
                {...paletteButton({ name: element.name, color: element.color })}
                className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 hover:brightness-95"
                style={{ backgroundColor: element.color }}
              >
                {element.name}
              </button>
            ))}
            <button {...paletteButton({ name: t.newName, color: null })} className="btn btn-secondary border-dashed">
              {t.addEmpty}
            </button>
          </div>
        </section>
      )}

      {!split && cases.length > 1 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">{t.copy.caseTitle}</h2>
          <p className="text-sm text-neutral-600">{fmt(t.copy.caseHint, { case: t.cases[kind] })}</p>
          <div className="flex flex-wrap gap-2">
            {cases
              .filter((c) => c !== kind)
              .map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={!segments.some((s) => s.case === c)}
                  onClick={() => {
                    setSelected(null);
                    change(copyCase(frame, { params, segments }, c, kind));
                  }}
                  className="btn btn-secondary"
                >
                  {fmt(t.copy.fromCase, { case: t.cases[c] })}
                </button>
              ))}
          </div>
        </section>
      )}

      <WindowSheet params={params} kinds={cases} kind={split ? null : kind} onChange={(next) => change({ params: next, segments })} />
      <CopyForm targets={targets} ready={!dirty} copy={(ids, withWindows) => copy(base, ids, withWindows)} />

      <div className="sticky bottom-0 z-30 flex flex-wrap items-center gap-2 border-t border-neutral-200 bg-white py-3">
        <button type="button" onClick={onSave} disabled={!dirty || saving} className="btn btn-primary">
          {saving ? messages.form.saving : messages.form.save}
        </button>
        <button type="button" onClick={() => step(undo)} disabled={history.past.length === 0 || saving} className="btn btn-secondary">
          {t.undo}
        </button>
        <button type="button" onClick={() => step(redo)} disabled={history.future.length === 0 || saving} className="btn btn-secondary">
          {t.redo}
        </button>
        <span className="text-sm text-neutral-600">{dirty ? t.unsaved : (result?.ok && result.text) || t.unchanged}</span>
        {result && !result.ok && (
          <div role="alert" className="w-full text-sm font-medium text-red-700">
            {result.problems.map((problem) => (
              <p key={problem}>{problem}</p>
            ))}
          </div>
        )}
      </div>
      {ghost && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 -translate-x-2 -translate-y-1/2 rounded-md border border-neutral-400 bg-white px-3 py-2 text-sm shadow-lg"
          style={{ left: ghost.x, top: ghost.y, backgroundColor: ghost.color ?? undefined }}
        >
          {ghost.name}
        </div>
      )}
      <p className="text-xs text-neutral-500">{fmt(t.sampleNote, { arrival: formatClock(arrival) })}</p>
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-neutral-700">{label}</span>
      <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-neutral-300">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={`px-3 py-2 text-sm ${option.value === value ? "bg-sky-700 text-white" : "bg-white text-neutral-800 hover:bg-neutral-50"}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Warnings({ names, text }: { names: readonly string[]; text: string }) {
  if (names.length === 0) return null;
  return (
    <p role="status" className="rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">
      ⚠ {fmt(text, { names: names.join(", ") })}
    </p>
  );
}

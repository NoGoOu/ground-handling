"use client";

import { useState, type ReactNode } from "react";
import { FormField } from "@/components/form-field";
import { messages } from "@/lib/messages";
import { casesOf, endAt, endTime, renameSegment, setEnd, type Side } from "@/lib/timeline/edit";
import type { SourceSegment } from "@/lib/timeline/source";
import { formatEnd, parseEnd, type TimeForm } from "@/lib/timeline/time-text";
import { BOTH_PARTS, MAX_TEMPLATE_MINUTES, type Anchor, type FlightKind, type TemplateParams, type Timeline } from "@/lib/turnaround";

// What can be done by dragging, as forms (docs/tervek/feladat-idovonal.md,
// "Szerkesztő (a sablon admin felületén)").

const t = messages.timeline;

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Text taken when the field is left or on Enter; what cannot be read stays, with the reason. */
function TextField({ label, hint, value, take, maxLength }: {
  label: string;
  hint?: string;
  value: string;
  /** Null when it was taken, else what is wrong. */
  take: (text: string) => string | null;
  maxLength?: number;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const done = () => {
    const problem = typed === null || typed === value ? null : take(typed);
    setError(problem);
    if (!problem) setTyped(null);
  };
  return (
    <FormField label={label} hint={hint} error={error ?? undefined}>
      <input
        value={typed ?? value}
        maxLength={maxLength}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={done}
        onKeyDown={(event) => event.key === "Enter" && done()}
        className="input"
      />
    </FormField>
  );
}

export function SegmentSheet({ segment, segments, timeline, form, onSegments, onRemove, onClose }: {
  segment: SourceSegment;
  segments: readonly SourceSegment[];
  timeline: Timeline;
  form: TimeForm;
  onSegments: (segments: SourceSegment[]) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { id } = segment;
  const anchors: Anchor[] = segment.case === "TURNAROUND" ? ["ARRIVAL", "DEPARTURE"] : segment.case === "ARRIVAL_ONLY" ? ["ARRIVAL"] : ["DEPARTURE"];

  const side = (key: Side) => {
    const end = segment[key];
    return (
      <div key={key} className="flex flex-wrap gap-3">
        <div className="w-32">
          <TextField
            label={t.sides[key]}
            value={formatEnd(timeline, end, form)}
            take={(text) => {
              const read = parseEnd(text, end.anchor, timeline);
              if (!read || Math.abs(read.offsetMinutes) > MAX_TEMPLATE_MINUTES) return t.errors.time;
              onSegments(setEnd(segments, id, key, read));
              return null;
            }}
          />
        </div>
        {anchors.length > 1 && (
          <div className="w-36">
            <FormField label={t.anchorLabels[key]}>
              <select
                value={end.anchor}
                onChange={(event) => onSegments(setEnd(segments, id, key, endAt(timeline, event.target.value as Anchor, endTime(timeline, end))))}
                className="input"
              >
                {anchors.map((anchor) => (
                  <option key={anchor} value={anchor}>
                    {messages.ruleSheets.values.anchor[anchor]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        )}
      </div>
    );
  };

  return (
    <Sheet title={segment.name}>
      <div className="flex flex-wrap gap-3">
        <div className="w-60">
          <TextField
            label={messages.timeline.elements.name}
            value={segment.name}
            maxLength={60}
            take={(text) => {
              if (!text.trim()) return t.errors.name;
              onSegments(renameSegment(segments, id, { name: text.trim() }));
              return null;
            }}
          />
        </div>
        <ColorField value={segment.color} onChange={(color) => onSegments(renameSegment(segments, id, { color }))} />
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">{(["start", "end"] as const).map(side)}</div>
      <p className="text-sm text-neutral-600">{t.timeHint}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onClose} className="btn btn-secondary">
          {t.close}
        </button>
        <button type="button" onClick={onRemove} className="btn btn-danger">
          {t.remove}
        </button>
      </div>
    </Sheet>
  );
}

const DEFAULT_COLOR = "#bae6fd";

/** The picker reports every shade it passes over: only the one it is left at is an edit. */
function ColorField({ value, onChange }: { value: string | null; onChange: (color: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <FormField label={t.elements.color}>
      <input
        type="color"
        value={picked ?? value ?? DEFAULT_COLOR}
        onChange={(event) => setPicked(event.target.value)}
        onBlur={() => {
          if (picked && picked !== value) onChange(picked);
          setPicked(null);
        }}
        className="h-10 w-16 rounded-md border border-neutral-300 bg-white p-1"
      />
    </FormField>
  );
}

const EDGES = {
  beforeArrivalMinutes: ["TURNAROUND", "ARRIVAL_ONLY"],
  afterArrivalMinutes: ["ARRIVAL_ONLY"],
  beforeDepartureMinutes: ["DEPARTURE_ONLY"],
  afterDepartureMinutes: ["TURNAROUND", "DEPARTURE_ONLY"],
} as const satisfies Partial<Record<keyof TemplateParams, readonly FlightKind[]>>;

/** The edges of the windows: the four values, those of the case shown, or all on a split turnaround. */
export function WindowSheet({ params, kinds, kind, onChange }: {
  params: TemplateParams;
  kinds: readonly FlightKind[];
  kind: FlightKind | null;
  onChange: (params: TemplateParams) => void;
}) {
  const keys = (Object.keys(EDGES) as (keyof typeof EDGES)[]).filter((key) =>
    kind ? (EDGES[key] as readonly FlightKind[]).includes(kind) : (EDGES[key] as readonly FlightKind[]).some((k) => kinds.includes(k)),
  );
  return (
    <Sheet title={t.window}>
      <div className="flex flex-wrap gap-3">
        {keys.map((key) => (
          <div key={key} className="w-56">
            <TextField
              label={t.edges[key]}
              hint={kinds.length === casesOf(BOTH_PARTS).length ? t.edgeCases[key] : undefined}
              value={String(params[key])}
              take={(text) => {
                const minutes = /^\d{1,4}$/.test(text.trim()) ? Number(text) : NaN;
                if (!(minutes <= MAX_TEMPLATE_MINUTES)) return t.errors.minutes;
                onChange({ ...params, [key]: minutes });
                return null;
              }}
            />
          </div>
        ))}
      </div>
      <p className="text-sm text-neutral-600">{t.windowHint}</p>
    </Sheet>
  );
}

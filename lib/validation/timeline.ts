import { z } from "zod";
import { messages } from "@/lib/messages";
import { sourceSegmentSchema } from "@/lib/timeline/source";
import { MAX_TEMPLATE_MINUTES } from "@/lib/turnaround";

// What the segment editor saves, and the ready-made elements it offers
// (docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)").

const t = messages.timeline;

export const MAX_NAME = 60;
/** Far above any real task; keeps a broken client from filling the database. */
const MAX_SEGMENTS = 200;

const name = z.string().trim().min(1, t.errors.name).max(MAX_NAME, t.errors.name);
const color = z.string().regex(/^#[0-9a-f]{6}$/, t.errors.color);
const minutes = z.number().int().min(0, t.errors.minutes).max(MAX_TEMPLATE_MINUTES, t.errors.minutes);
const offset = z.number().int().min(-MAX_TEMPLATE_MINUTES, t.errors.minutes).max(MAX_TEMPLATE_MINUTES, t.errors.minutes);

const side = sourceSegmentSchema.shape.start.extend({ offsetMinutes: offset });

export const timelineDraftSchema = z.object({
  params: z.object({
    minTurnaroundMinutes: minutes,
    beforeArrivalMinutes: minutes,
    afterArrivalMinutes: minutes,
    beforeDepartureMinutes: minutes,
    afterDepartureMinutes: minutes,
    minBreakMinutes: minutes,
  }),
  segments: z
    .array(sourceSegmentSchema.extend({ name, color: color.nullable(), start: side, end: side }))
    .max(MAX_SEGMENTS)
    .superRefine((segments, context) => {
      const byId = new Map(segments.map((s) => [s.id, s]));
      const broken =
        byId.size !== segments.length ||
        segments.some((s) => {
          if (s.parentId === null) return false;
          // One level only, inside the same case.
          const parent = byId.get(s.parentId);
          return !parent || parent.parentId !== null || parent.case !== s.case;
        });
      if (broken) context.addIssue({ code: "custom", message: messages.errors.invalidInput });
    }),
});

export const ELEMENT_FIELDS = ["name", "color", "order"] as const;
export type ElementFormInput = Record<(typeof ELEMENT_FIELDS)[number], string>;

export const segmentElementSchema = z.object({
  name,
  color,
  order: z.coerce.number(t.errors.order).int(t.errors.order).min(0, t.errors.order).max(9999, t.errors.order),
});

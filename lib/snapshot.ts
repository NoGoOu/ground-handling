import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { SegmentDef } from "@/lib/timeline/segments";
import type { MilestoneDef, TemplateParams, TemplateParts } from "@/lib/turnaround";

// A completed task keeps the template as it was at completion
// (docs/spec/jaratok.md, "Sablon és mérföldkövek").

const minutes = z.number().int();

const paramsSchema = z.object({
  minTurnaroundMinutes: minutes,
  beforeArrivalMinutes: minutes,
  afterArrivalMinutes: minutes,
  beforeDepartureMinutes: minutes,
  afterDepartureMinutes: minutes,
  minBreakMinutes: minutes,
});

/** The parameters of the snapshots made before the four window values. */
const olderParamsSchema = z.object({
  minTurnaroundMinutes: minutes,
  travelMinutes: minutes,
  postDepartureMinutes: minutes,
  departureReportMinutes: minutes,
  minBreakMinutes: minutes,
});

const segmentEndSchema = z.object({
  anchor: z.enum(["ARRIVAL", "DEPARTURE"]),
  offsetMinutes: minutes,
  milestoneId: z.string().nullable(),
  own: z.boolean().optional(),
  fixedAt: z.string().optional(),
});

const snapshotSchema = z.object({
  params: z.union([paramsSchema, olderParamsSchema]),
  milestones: z.array(
    z.object({
      id: z.string(),
      order: minutes,
      code: z.string(),
      name: z.string(),
      anchor: z.enum(["ARRIVAL", "DEPARTURE"]),
      offsetMinutes: minutes,
      required: z.boolean(),
      part: z.enum(["ARRIVAL_PART", "DEPARTURE_PART"]),
    }),
  ),
  /** The template's parts (docs/spec/jaratok.md, "Feladattípusok"); older snapshots have both. */
  parts: z.object({ arrival: z.boolean(), departure: z.boolean() }).optional(),
  /** Older snapshots have none. */
  segments: z
    .array(
      z.object({
        id: z.string(),
        case: z.enum(["TURNAROUND", "ARRIVAL_ONLY", "DEPARTURE_ONLY"]),
        parentId: z.string().nullable(),
        order: minutes,
        name: z.string(),
        color: z.string().nullable(),
        start: segmentEndSchema,
        end: segmentEndSchema,
      }),
    )
    .optional(),
});

/**
 * The four window values of a snapshot made before them, giving the same
 * windows (docs/spec/jaratok.md, "Ügynök-foglaltság"). The migration did the same
 * to the templates; the snapshots stay as they were saved.
 */
export function windowParams(
  older: z.output<typeof olderParamsSchema>,
  milestones: readonly Pick<MilestoneDef, "anchor" | "offsetMinutes" | "part">[],
): TemplateParams {
  // No milestone is planned earlier than the one before it (time rule 3), so
  // the last one is at the greatest offset.
  const offsets = milestones.filter((m) => m.part === "ARRIVAL_PART" && m.anchor === "ARRIVAL").map((m) => m.offsetMinutes);
  return {
    minTurnaroundMinutes: older.minTurnaroundMinutes,
    beforeArrivalMinutes: older.travelMinutes,
    afterArrivalMinutes: Math.max(0, ...offsets) + older.travelMinutes,
    beforeDepartureMinutes: older.departureReportMinutes + older.travelMinutes,
    afterDepartureMinutes: older.postDepartureMinutes,
    minBreakMinutes: older.minBreakMinutes,
  };
}

export interface TemplateSnapshot {
  params: TemplateParams;
  milestones: MilestoneDef[];
  parts?: TemplateParts;
  segments?: SegmentDef[];
}

type SnapshotSource = TemplateParams & {
  milestones: readonly MilestoneDef[];
  parts?: TemplateParts;
  segments?: readonly SegmentDef[];
};

export function buildTemplateSnapshot(template: SnapshotSource): TemplateSnapshot {
  return {
    ...(template.parts ? { parts: { arrival: template.parts.arrival, departure: template.parts.departure } } : {}),
    params: {
      minTurnaroundMinutes: template.minTurnaroundMinutes,
      beforeArrivalMinutes: template.beforeArrivalMinutes,
      afterArrivalMinutes: template.afterArrivalMinutes,
      beforeDepartureMinutes: template.beforeDepartureMinutes,
      afterDepartureMinutes: template.afterDepartureMinutes,
      minBreakMinutes: template.minBreakMinutes,
    },
    milestones: template.milestones.map((m) => ({
      id: m.id,
      order: m.order,
      code: m.code,
      name: m.name,
      anchor: m.anchor,
      offsetMinutes: m.offsetMinutes,
      required: m.required,
      part: m.part,
    })),
    ...(template.segments ? { segments: [...template.segments] } : {}),
  };
}

/** The snapshot as a value for the Task.templateSnapshot JSON column (it is plain data). */
export function templateSnapshotJson(template: SnapshotSource): Prisma.InputJsonValue {
  return buildTemplateSnapshot(template) as unknown as Prisma.InputJsonValue;
}

/** Returns null for missing or malformed snapshots. */
export function parseTemplateSnapshot(value: unknown): TemplateSnapshot | null {
  const result = snapshotSchema.safeParse(value);
  if (!result.success) return null;
  const { params, ...rest } = result.data;
  return { ...rest, params: "travelMinutes" in params ? windowParams(params, rest.milestones) : params };
}

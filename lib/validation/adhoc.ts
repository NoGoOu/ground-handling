import { z } from "zod";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { requiredTime, travelMinutes } from "@/lib/validation/shift";

// The form of an ad hoc task (docs/tervek/adhoc-feladatok.md, "Az ad hoc feladat").

const e = messages.adHoc.errors;

export const MAX_HEADCOUNT = 20;
/** Like a flight's window, it reaches at most into the next day (docs/spec/letszamigeny.md, "Számítás"). */
const MAX_HOURS = 24;

export const AD_HOC_FIELDS = [
  "name",
  "description",
  "taskTypeId",
  "start",
  "end",
  "travelBeforeMinutes",
  "travelAfterMinutes",
  "headcount",
  "location",
  "flightId",
  "agentId",
] as const;

export type AdHocFormInput = Record<(typeof AD_HOC_FIELDS)[number], string> & { requires: string[] };

const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

export const adHocSchema = z
  .object({
    name: z.string().trim().min(1, e.name).max(80, e.name),
    description: optional(500, e.description),
    taskTypeId: z.string().min(1, e.taskType),
    start: requiredTime,
    end: requiredTime,
    travelBeforeMinutes: travelMinutes,
    travelAfterMinutes: travelMinutes,
    headcount: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, fmt(e.headcount, { max: MAX_HEADCOUNT }))
      .transform(Number)
      .refine((n) => n >= 1 && n <= MAX_HEADCOUNT, fmt(e.headcount, { max: MAX_HEADCOUNT })),
    location: optional(60, e.location),
    flightId: z.string().transform((value) => value || null),
    /** Only when it is made: the agent of the first place; null: the system assigns. */
    agentId: z.string().transform((value) => value || null),
    requires: z.array(z.string()).transform((ids) => [...new Set(ids)]),
  })
  .refine((v) => v.end.getTime() > v.start.getTime(), { path: ["end"], message: e.endBeforeStart })
  .refine((v) => v.end.getTime() - v.start.getTime() <= MAX_HOURS * 3_600_000, { path: ["end"], message: fmt(e.tooLong, { hours: MAX_HOURS }) });

export type AdHocInput = z.output<typeof adHocSchema>;

import { z } from "zod";
import { messages } from "@/lib/messages";

// Task types (docs/spec/jaratok.md, "Feladattípusok").

const e = messages.taskTypes.errors;

export const TASK_TYPE_FIELDS = ["name", "code"] as const;
export type TaskTypeFormInput = Record<(typeof TASK_TYPE_FIELDS)[number], string>;

export const taskTypeSchema = z.object({
  name: z.string().trim().min(1, e.name).max(60, e.name),
  // A short code for the band view boxes, e.g. GOU or HDS.
  code: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.string().regex(/^[A-Z0-9]{2,8}$/, e.code)),
});

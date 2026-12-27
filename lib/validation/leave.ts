import { z } from "zod";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { daysBetween } from "@/lib/qualifications";
import { parseLocalDate } from "@/lib/time";

// The leave request of an agent (docs/tervek/beosztas-keszito.md, "Szabadság").

const e = messages.leave.errors;
const MAX_LEAVE_DAYS = 92;

const dayField = z.string().trim().refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && parseLocalDate(value) !== null, e.day);

export const LEAVE_FIELDS = ["firstDay", "lastDay", "note"] as const;
export type LeaveFormInput = Record<(typeof LEAVE_FIELDS)[number], string>;

export const leaveSchema = (today: string) =>
  z
    .object({ firstDay: dayField, lastDay: dayField, note: z.string().trim().max(200, e.note) })
    .refine((v) => v.firstDay > today, { path: ["firstDay"], message: e.past })
    .refine((v) => v.lastDay >= v.firstDay, { path: ["lastDay"], message: e.order })
    .refine((v) => daysBetween(v.firstDay, v.lastDay) < MAX_LEAVE_DAYS, { path: ["lastDay"], message: fmt(e.length, { days: MAX_LEAVE_DAYS }) });

import { z } from "zod";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { LABOUR } from "@/lib/rostering/limits";
import { DAYPARTS, type Daypart, type RosterSettings } from "@/lib/rostering/settings";
import { parseLocalDate } from "@/lib/time";

// The forms of the roster maker (docs/tervek/beosztas-keszito.md, "A dolgozó
// beállításai", "Munkajogi keretek").

const w = messages.rosterMaker.worker.errors;
const s = messages.rosterMaker.settings.errors;

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const DAY_MINUTES = 1440;

/** Minutes from midnight of "HH:MM"; null when it is no time. */
export function timeMinutes(text: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function timeText(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function wholeNumber(min: number, max: number, message: string) {
  return z.string().trim().regex(/^\d+$/, message).transform(Number).pipe(z.number().min(min, message).max(max, message));
}

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && parseLocalDate(value) !== null;

export const WORKER_FIELDS = [
  "employment",
  "weeklyHours",
  "rhythm",
  "cycleStart",
  "preference",
  "note",
  ...WEEKDAYS.flatMap((day) => [`start${day}` as const, `end${day}` as const]),
] as const;
export type WorkerFormInput = Record<(typeof WORKER_FIELDS)[number], string>;

export interface WorkerData {
  employment: "FULL_TIME" | "PART_TIME";
  weeklyHours: number;
  rhythm: "THREE_TWO" | "FIXED";
  cycleStart: string | null;
  preference: Daypart | null;
  note: string | null;
  fixedDays: { weekday: number; startMinutes: number; endMinutes: number }[];
}

/** The settings of a worker, or the errors by field. */
export function parseWorker(values: WorkerFormInput): { data: WorkerData } | { errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const { employment, rhythm } = values;
  if (employment !== "FULL_TIME" && employment !== "PART_TIME") errors.employment = w.choice;
  if (rhythm !== "THREE_TWO" && rhythm !== "FIXED") errors.rhythm = w.choice;
  const preference = values.preference === "" ? null : (DAYPARTS.find((part) => part === values.preference) ?? undefined);
  if (preference === undefined) errors.preference = w.choice;

  const weeklyHours = /^\d+$/.test(values.weeklyHours.trim()) ? Number(values.weeklyHours) : NaN;
  if (employment === "FULL_TIME" && weeklyHours !== LABOUR.fullWeekHours) errors.weeklyHours = fmt(w.fullTimeHours, { hours: LABOUR.fullWeekHours });
  if (employment === "PART_TIME" && !(weeklyHours >= 1 && weeklyHours < LABOUR.fullWeekHours)) {
    errors.weeklyHours = fmt(w.partTimeHours, { max: LABOUR.fullWeekHours - 1 });
  }

  // Only what belongs to the rhythm is kept.
  const cycleStart = rhythm === "THREE_TWO" ? values.cycleStart.trim() : null;
  if (cycleStart !== null && !isDay(cycleStart)) errors.cycleStart = w.cycleStart;
  const fixedDays: WorkerData["fixedDays"] = [];
  if (rhythm === "FIXED") {
    for (const weekday of WEEKDAYS) {
      const [from, to] = [values[`start${weekday}`].trim(), values[`end${weekday}`].trim()];
      if (from === "" && to === "") continue;
      const [startMinutes, endMinutes] = [timeMinutes(from), timeMinutes(to)];
      const length = startMinutes === null || endMinutes === null ? 0 : (endMinutes - startMinutes + DAY_MINUTES) % DAY_MINUTES;
      if (startMinutes === null || endMinutes === null || length === 0 || length > LABOUR.maxDailyMinutes) errors.fixedDays = fixedError;
      else fixedDays.push({ weekday, startMinutes, endMinutes });
    }
    if (fixedDays.length === 0) errors.fixedDays = fixedError;
  }
  const note = values.note.trim();
  if (note.length > 200) errors.note = w.note;

  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: { employment: employment as WorkerData["employment"], weeklyHours, rhythm: rhythm as WorkerData["rhythm"], cycleStart, preference: preference ?? null, note: note || null, fixedDays },
  };
}
const fixedError = fmt(w.fixedDays, { hours: LABOUR.maxDailyMinutes / 60 });

export const minimumField = (weekday: number, daypart: Daypart) => `min-${weekday}-${daypart}`;

const settingsSchema = z.object({
  dailyRestMinutes: wholeNumber(LABOUR.reducedDailyRestMinutes, DAY_MINUTES, fmt(s.dailyRest, { min: LABOUR.reducedDailyRestMinutes })),
  frameMonths: wholeNumber(1, LABOUR.maxFrameMonths, fmt(s.frameMonths, { max: LABOUR.maxFrameMonths })),
});
const peopleSchema = wholeNumber(0, 50, s.people);

export function parseRosterSettings(get: (name: string) => string): { data: RosterSettings } | { errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const parsed = settingsSchema.safeParse({ dailyRestMinutes: get("dailyRestMinutes"), frameMonths: get("frameMonths") });
  if (!parsed.success) for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
  const minimums: { weekday: number; daypart: Daypart; people: number }[] = [];
  for (const weekday of WEEKDAYS) {
    for (const daypart of DAYPARTS) {
      const people = peopleSchema.safeParse(get(minimumField(weekday, daypart)) || "0");
      if (people.success) minimums.push({ weekday, daypart, people: people.data });
      else errors.minimums = s.people;
    }
  }
  if (!parsed.success || Object.keys(errors).length > 0) return { errors };
  return { data: { ...parsed.data, breakIsWork: get("breakIsWork") === "on", minimums } };
}

export const calendarDaySchema = z.object({
  date: z.string().trim().refine(isDay, s.date),
  kind: z.enum(["HOLIDAY", "REST_DAY", "WORKDAY"]),
  name: z.string().trim().max(60, s.name),
});

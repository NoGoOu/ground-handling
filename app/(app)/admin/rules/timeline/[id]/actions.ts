"use server";

import { refresh } from "next/cache";
import { copyTimelineSetup, saveTimelineSetup } from "@/lib/data/timeline-setup";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageAirlines } from "@/lib/permissions";
import { problemText } from "@/lib/rule-sheets/setup";
import { getCurrentUser } from "@/lib/session";
import type { TimelineDraft } from "@/lib/timeline/edit";
import { timelineDraftSchema } from "@/lib/validation/timeline";

export type SaveResult = { ok: true; text: string } | { ok: false; problems: string[] };

const failed = (...problems: string[]): SaveResult => ({ ok: false, problems });

/** Saves the draft over the one the editor opened with. */
export async function saveTimeline(id: string, base: TimelineDraft, draft: TimelineDraft): Promise<SaveResult> {
  const actor = await getCurrentUser();
  if (!actor || !canManageAirlines(actor)) return failed(messages.errors.forbidden);
  const [from, to] = [timelineDraftSchema.safeParse(base), timelineDraftSchema.safeParse(draft)];
  if (!from.success || !to.success || typeof id !== "string") {
    return failed(...new Set(to.success ? [messages.errors.invalidInput] : to.error.issues.map((issue) => issue.message)));
  }
  return told(await saveTimelineSetup(id, from.data, to.data), messages.timeline.saved);
}

/** Copies the saved timeline, still as the editor has it, to other airlines' or task types' times. */
export async function copyTimeline(id: string, base: TimelineDraft, targets: string[], withWindows: boolean): Promise<SaveResult> {
  const actor = await getCurrentUser();
  if (!actor || !canManageAirlines(actor)) return failed(messages.errors.forbidden);
  const from = timelineDraftSchema.safeParse(base);
  if (!from.success || typeof id !== "string" || !Array.isArray(targets) || !targets.every((target) => typeof target === "string")) {
    return failed(messages.errors.invalidInput);
  }
  return told(await copyTimelineSetup(id, from.data, targets, withWindows === true), messages.timeline.copy.copied);
}

function told(outcome: Awaited<ReturnType<typeof saveTimelineSetup>>, text: string): SaveResult {
  if (outcome === "notFound") return failed(messages.errors.notFound);
  if (outcome === "conflict") return failed(messages.timeline.errors.conflict);
  if (outcome.errors.length > 0) return failed(...outcome.errors.map(problemText));
  refresh();
  return { ok: true, text: fmt(text, { count: outcome.flights }) };
}

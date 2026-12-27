"use server";

import { refresh } from "next/cache";
import { saveTimelineSetup } from "@/lib/data/timeline-setup";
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
  const outcome = await saveTimelineSetup(id, from.data, to.data);
  if (outcome === "notFound") return failed(messages.errors.notFound);
  if (outcome === "conflict") return failed(messages.timeline.errors.conflict);
  if (outcome.errors.length > 0) return failed(...outcome.errors.map(problemText));
  refresh();
  return { ok: true, text: fmt(messages.timeline.saved, { count: outcome.flights }) };
}

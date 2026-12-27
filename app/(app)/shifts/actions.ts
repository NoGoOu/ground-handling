"use server";

import { refresh } from "next/cache";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { publishRange } from "@/lib/data/publications";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canPublishRoster } from "@/lib/permissions";
import { parseLocalDate } from "@/lib/time";

const e = messages.publish.errors;

/** Publishing a period (docs/spec/beosztas.md, "Beosztás rétegei"). */
export async function publishPeriod(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await actionUser(canPublishRoster);

    const start = String(formData.get("start") ?? "");
    const end = String(formData.get("end") ?? "");
    if (!parseLocalDate(start) || !parseLocalDate(end)) throw new ActionError(e.date);
    if (end < start) throw new ActionError(e.endBeforeStart);

    const result = await publishRange(start, end, actor.id);
    if (!result.ok) throw new ActionError(fmt(e.alreadyPublished, result.clash));

    refresh();
    return result.shifts === 0 ? { ok: true, warning: messages.publish.nothingToPublish } : { ok: true };
  });
}

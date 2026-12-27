"use server";

import { refresh } from "next/cache";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { giveBackDay } from "@/lib/data/hand-planned";
import { publishedDays, runRosterMaker, RosterRunFailure } from "@/lib/data/roster-maker";
import { switchMonthlyRun } from "@/lib/data/roster-settings";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canPlan, canPublishRoster } from "@/lib/permissions";
import { publishTooLate } from "@/lib/rostering/schedule";
import { parseLocalDate } from "@/lib/time";

// The roster maker (docs/tervek/beosztas-keszito.md, "Felület").

const t = messages.rosterMaker;

/** "Futtatás most": the draft of the chosen month. */
export async function runNow(month: string): Promise<{ notice?: string; warning?: string; error?: string }> {
  let done = { notice: "", warning: undefined as string | undefined };
  const result = await runAction(async () => {
    const actor = await actionUser(canPlan);
    if (!/^\d{4}-\d{2}$/.test(month) || !parseLocalDate(`${month}-01`)) throw new ActionError(messages.errors.invalidInput);
    const now = new Date();
    try {
      const { firstDay, ...counts } = await runRosterMaker(month, { userId: actor.id, now });
      done = { notice: fmt(t.run.done, counts), warning: publishTooLate(firstDay, now) ? t.run.late : undefined };
    } catch (error) {
      if (error instanceof RosterRunFailure) throw new ActionError(t.errors[error.reason]);
      throw error;
    }
    refresh();
  });
  return result.ok ? done : { error: result.error };
}

/** The monthly run also publishes, so switching it takes both permissions. */
export async function switchMonthly(enabled: boolean): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser((user) => canPlan(user) && canPublishRoster(user));
    await switchMonthlyRun(enabled, new Date());
    refresh();
  });
}

export async function giveBack(day: string): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canPlan);
    if (!parseLocalDate(day) || (await publishedDays(day, day)).has(day)) throw new ActionError(messages.errors.invalidInput);
    await giveBackDay(day);
    refresh();
  });
}

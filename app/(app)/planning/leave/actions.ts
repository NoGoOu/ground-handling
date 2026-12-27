"use server";

import { refresh } from "next/cache";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { decideLeave } from "@/lib/data/leave";
import { messages } from "@/lib/messages";
import { canPlan } from "@/lib/permissions";

/** The planner's decision (docs/tervek/beosztas-keszito.md, "Szabadság"); it can be changed later. */
export async function decideLeaveAction(id: string, approve: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await actionUser(canPlan);
    if (!(await decideLeave(id, approve ? "APPROVED" : "REJECTED", actor.id))) throw new ActionError(messages.leave.errors.notFound);
    refresh();
  });
}

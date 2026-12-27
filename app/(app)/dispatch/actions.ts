"use server";

import { refresh } from "next/cache";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { setAdHocLock, getAdHocPlace } from "@/lib/data/adhoc";
import { runDispatcher, setTaskLock, switchDispatcher } from "@/lib/data/dispatch";
import { getTaskView, taskAssignment } from "@/lib/data/tasks";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTask, canAssignTasks, canManageSettings, placeAssignment } from "@/lib/permissions";

// The automatic dispatcher (docs/tervek/pi-teszt.md, "Napló és felület") and
// the locks of the assignments (docs/tervek/pi-teszt.md, "Mihez nyúlhat").

const t = messages.dispatch;

export async function switchDispatch(enabled: boolean): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canManageSettings);
    await switchDispatcher(enabled === true);
    refresh();
  });
}

/** "Futtatás most"; the outcome comes back as the notice of the button. */
export async function runDispatchNow(): Promise<{ notice?: string; error?: string }> {
  let notice = "";
  const result = await runAction(async () => {
    await actionUser(canAssignTasks);
    const done = await runDispatcher();
    if (!done) throw new ActionError(t.busy);
    notice = fmt(t.done, done);
    refresh();
  });
  return result.ok ? { notice } : { error: result.error };
}

/** Locks or opens a box of the band view: "<task or place>:<part>". */
export async function setLock(boxId: string, adHoc: boolean, locked: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const user = await actionUser(canAssignTasks);
    const [id, part] = typeof boxId === "string" ? boxId.split(":") : [];
    if (!id || (part !== "WHOLE" && part !== "ARRIVAL_PART" && part !== "DEPARTURE_PART")) throw new ActionError(messages.errors.invalidInput);
    if (adHoc) {
      const found = await getAdHocPlace(id);
      if (!found) throw new ActionError(messages.errors.notFound);
      if (!canAssignTask(user, placeAssignment(found.place.agentId))) throw new ActionError(messages.errors.forbidden);
      await setAdHocLock(id, locked === true);
    } else {
      const task = await getTaskView(id);
      if (!task) throw new ActionError(messages.errors.notFound);
      if (!canAssignTask(user, taskAssignment(task))) throw new ActionError(messages.errors.forbidden);
      await setTaskLock(id, part, locked === true);
    }
    refresh();
  });
}

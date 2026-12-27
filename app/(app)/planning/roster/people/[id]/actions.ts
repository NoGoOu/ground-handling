"use server";

import { refresh } from "next/cache";
import { saveWorker } from "@/lib/data/roster-settings";
import { messages } from "@/lib/messages";
import { canPlan } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { formValues, type FormState } from "@/lib/validation/form";
import { parseWorker, WORKER_FIELDS, type WorkerFormInput } from "@/lib/validation/roster-maker";

export type WorkerFormState = FormState<WorkerFormInput>;

/** The working time of an agent (docs/tervek/beosztas-keszito.md, "A dolgozó beállításai"). */
export async function saveWorkerAction(userId: string, _previous: WorkerFormState, formData: FormData): Promise<WorkerFormState> {
  const actor = await getCurrentUser();
  if (!actor || !canPlan(actor)) return { message: messages.errors.forbidden };
  const values = formValues(formData, WORKER_FIELDS);
  const parsed = parseWorker(values);
  if ("errors" in parsed) return { errors: parsed.errors, values };
  if (!(await saveWorker(userId, parsed.data))) return { message: messages.rosterMaker.worker.errors.notAgent, values };
  refresh();
  return { notice: messages.form.saved, values };
}

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { createAdHocTask, deleteAdHocTask, updateAdHocTask } from "@/lib/data/adhoc";
import { findAssignableAgent } from "@/lib/data/users";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignToAgent, canManageAdHoc } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { toLocalDate } from "@/lib/time";
import { AD_HOC_FIELDS, adHocSchema, type AdHocFormInput } from "@/lib/validation/adhoc";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/form";

// Ad hoc tasks (docs/tervek/adhoc-feladatok.md, "Ki hozhatja létre").

const t = messages.adHoc;

/** `confirm`: people would lose their place, so the next attempt has to confirm it. */
export type AdHocFormState = FormState<AdHocFormInput> & { confirm?: boolean };

const valuesOf = (formData: FormData): AdHocFormInput => ({
  ...formValues(formData, AD_HOC_FIELDS),
  requires: formData.getAll("requires").filter((value) => typeof value === "string"),
});

export async function createAdHoc(_previous: AdHocFormState, formData: FormData): Promise<AdHocFormState> {
  const user = await getCurrentUser();
  if (!user || !canManageAdHoc(user)) return { message: messages.errors.forbidden };
  const values = valuesOf(formData);
  const parsed = adHocSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { agentId } = parsed.data;
  if (agentId) {
    // Giving it to someone is an assignment, inside the actor's scope.
    if (!canAssignToAgent(user, agentId)) return { errors: { agentId: messages.errors.forbidden }, values };
    if (!(await findAssignableAgent(agentId))) return { errors: { agentId: messages.assignment.invalidAgent }, values };
  }
  const id = await createAdHocTask(parsed.data, user.id);
  if (id === "reference") return { message: t.errors.reference, values };
  redirect(`/ad-hoc/${id}`);
}

export async function updateAdHoc(id: string, _previous: AdHocFormState, formData: FormData): Promise<AdHocFormState> {
  const user = await getCurrentUser();
  if (!user || !canManageAdHoc(user)) return { message: messages.errors.forbidden };
  const values = valuesOf(formData);
  const parsed = adHocSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const result = await updateAdHocTask(id, parsed.data, user.id, formData.get("confirmed") === "on");
  if (typeof result === "object") return { message: fmt(t.confirmRemove, { names: result.losing.join(", ") }), values, confirm: true };
  if (result === "notFound") return { message: messages.errors.notFound, values };
  if (result === "started" || result === "reference") return { message: t.errors[result], values };
  refresh();
  return { notice: result === "saved" ? t.saved : t.unchanged };
}

export async function deleteAdHoc(id: string, start: Date): Promise<ActionResult> {
  return runAction(async () => {
    const user = await actionUser(canManageAdHoc);
    const result = await deleteAdHocTask(id, user.id);
    if (result === "notFound") throw new ActionError(messages.errors.notFound);
    if (result === "started") throw new ActionError(t.errors.started);
    redirect(`/ad-hoc?date=${toLocalDate(start)}`);
  });
}

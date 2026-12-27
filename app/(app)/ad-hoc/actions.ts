"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { dispatchNow } from "@/lib/data/dispatch";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import type { AdHocMoment } from "@/generated/prisma/enums";
import { AD_HOC_STEPS, momentsOf } from "@/lib/adhoc";
import { assignAdHocPlace, correctAdHocRecord, createAdHocTask, deleteAdHocTask, getAdHocPlace, stepAdHocPlace, updateAdHocTask } from "@/lib/data/adhoc";
import { boxWarning } from "@/lib/data/board";
import { findAssignableAgent } from "@/lib/data/users";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTask, canAssignTasks, canAssignToAgent, canChangeTaskStatus, canManageAdHoc, canRecordMilestone, placeAssignment } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { parseLocalDateTime, toLocalDate } from "@/lib/time";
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
  // Given out at once (docs/tervek/pi-teszt.md, "Mikor fut"), without holding up the page.
  after(dispatchNow);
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
  if (result === "saved") after(dispatchNow);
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

const isMoment = (value: unknown): value is AdHocMoment => value === "START" || value === "END";

/** The place with the permissions of a task part (docs/spec/jogosultsag.md); a place has one agent. */
async function loadPlace(placeId: string) {
  const found = typeof placeId === "string" ? await getAdHocPlace(placeId) : null;
  if (!found) throw new ActionError(messages.errors.notFound);
  return { ...found, assignment: placeAssignment(found.place.agentId) };
}

/** Giving a place to an agent, from the band view or the page of the task; a conflict only warns. */
export async function assignPlace(placeId: string, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await actionUser(canAssignTasks);
    const { task, assignment } = await loadPlace(placeId);
    const raw = formData.get("agentId");
    const agentId = typeof raw === "string" && raw !== "" ? raw : null;
    if (agentId && !(await findAssignableAgent(agentId))) throw new ActionError(messages.assignment.invalidAgent);
    if (!canAssignTask(user, assignment) || !canAssignToAgent(user, agentId)) throw new ActionError(messages.errors.forbidden);
    const result = await assignAdHocPlace(placeId, agentId, user.id);
    if (result === "notFound") throw new ActionError(messages.errors.notFound);
    if (result === "sameTask") throw new ActionError(t.errors.sameTask);
    refresh();
    return { ok: true, warning: agentId ? await boxWarning(toLocalDate(task.start), `${placeId}:WHOLE`) : undefined };
  });
}

export async function stepPlace(placeId: string, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await actionUser();
    const step = AD_HOC_STEPS.find((s) => s === formData.get("step"));
    if (!step) throw new ActionError(messages.errors.invalidInput);
    const { assignment } = await loadPlace(placeId);
    const allowed = canChangeTaskStatus(user, assignment) && (step === "back" || canRecordMilestone(user, assignment, "ARRIVAL_PART", null));
    if (!allowed) throw new ActionError(messages.errors.forbidden);
    const result = await stepAdHocPlace(placeId, step, user.id, new Date());
    if (result === "notFound") throw new ActionError(messages.errors.notFound);
    if (result === "stale") throw new ActionError(t.errors.stale);
    refresh();
  });
}

export async function correctTime(placeId: string, moment: AdHocMoment, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await actionUser();
    if (!isMoment(moment)) throw new ActionError(messages.errors.invalidInput);
    const { place, assignment } = await loadPlace(placeId);
    const record = place.records.find((r) => r.moment === moment);
    if (!record || !momentsOf(place.status).includes(moment)) throw new ActionError(messages.errors.notFound);
    if (!canRecordMilestone(user, assignment, "ARRIVAL_PART", record)) throw new ActionError(messages.errors.forbidden);
    const value = formData.get("time");
    const time = typeof value === "string" ? parseLocalDateTime(value) : null;
    if (!time) throw new ActionError(messages.task.invalidTime);
    await correctAdHocRecord({ placeId, moment, actualTime: time, userId: user.id });
    refresh();
    // Like the order of the milestones, it only warns.
    const other = momentsOf(place.status).includes("END") ? place.records.find((r) => r.moment !== moment)?.actualTime : undefined;
    const wrong = other && (moment === "START" ? time > other : time < other);
    return { ok: true, warning: wrong ? t.orderWarning : undefined };
  });
}

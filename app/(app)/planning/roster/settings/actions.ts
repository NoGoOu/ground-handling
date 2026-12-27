"use server";

import { refresh } from "next/cache";
import { actionUser, runAction, type ActionResult } from "@/lib/action";
import { addCalendarDay, removeCalendarDay, saveRosterSettings } from "@/lib/data/roster-settings";
import { messages } from "@/lib/messages";
import { canPlan } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/form";
import { calendarDaySchema, parseRosterSettings } from "@/lib/validation/roster-maker";

// The settings of the roster maker (docs/tervek/beosztas-keszito.md,
// "Munkajogi keretek", "A beosztás elkészítése").

export async function saveSettingsAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const actor = await getCurrentUser();
  if (!actor || !canPlan(actor)) return { message: messages.errors.forbidden };
  const values = Object.fromEntries([...formData].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const parsed = parseRosterSettings((name) => values[name] ?? "");
  if ("errors" in parsed) return { errors: parsed.errors, values };
  await saveRosterSettings(parsed.data);
  refresh();
  return { notice: messages.form.saved };
}

export async function addCalendarDayAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const actor = await getCurrentUser();
  if (!actor || !canPlan(actor)) return { message: messages.errors.forbidden };
  const values = formValues(formData, ["date", "kind", "name"] as const);
  const parsed = calendarDaySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  await addCalendarDay(parsed.data);
  refresh();
  return { notice: messages.rosterMaker.settings.added };
}

export async function removeCalendarDayAction(date: string): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canPlan);
    await removeCalendarDay(date);
    refresh();
  });
}

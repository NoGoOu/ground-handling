"use server";

import { refresh } from "next/cache";
import { requestLeave } from "@/lib/data/leave";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canViewRosterOf } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { toLocalDate } from "@/lib/time";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/form";
import { LEAVE_FIELDS, leaveSchema, type LeaveFormInput } from "@/lib/validation/leave";

export type LeaveFormState = FormState<LeaveFormInput>;

/** An agent asks for leave for themselves (docs/tervek/beosztas-keszito.md, "Szabadság"). */
export async function requestLeaveAction(_previous: LeaveFormState, formData: FormData): Promise<LeaveFormState> {
  const user = await getCurrentUser();
  if (!user || !user.teamId || !canViewRosterOf(user, user.id)) return { message: messages.errors.forbidden };
  const values = formValues(formData, LEAVE_FIELDS);
  const parsed = leaveSchema(toLocalDate(new Date())).safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const clash = await requestLeave(user.id, parsed.data);
  if (clash) return { message: fmt(messages.leave.errors.overlap, clash), values };
  refresh();
  return { notice: messages.leave.sent };
}

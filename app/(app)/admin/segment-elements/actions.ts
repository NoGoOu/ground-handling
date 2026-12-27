"use server";

import { refresh } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { actionUser, runAction, type ActionResult } from "@/lib/action";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { canManageAirlines } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/form";
import { ELEMENT_FIELDS, segmentElementSchema, type ElementFormInput } from "@/lib/validation/timeline";

// The ready-made segments of the timeline editor
// (docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)"). A segment made from one
// keeps its own name and colour, so they can be changed and deleted freely.

export type ElementFormState = FormState<ElementFormInput>;

const t = messages.timeline;

export async function saveElement(id: string | null, _previous: ElementFormState, formData: FormData): Promise<ElementFormState> {
  const actor = await getCurrentUser();
  if (!actor || !canManageAirlines(actor)) return { message: messages.errors.forbidden };
  const values = formValues(formData, ELEMENT_FIELDS);
  const parsed = segmentElementSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  try {
    if (id) await prisma.segmentElement.updateMany({ where: { id }, data: parsed.data });
    else await prisma.segmentElement.create({ data: parsed.data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { errors: { name: t.errors.nameTaken }, values };
    throw error;
  }
  refresh();
  return { notice: t.elements.saved };
}

export async function deleteElement(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canManageAirlines);
    await prisma.segmentElement.deleteMany({ where: { id } });
    refresh();
  });
}

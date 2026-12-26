"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { syncAirlineRules } from "@/lib/data/task-rules";
import { prisma } from "@/lib/db";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES } from "@/lib/demo-template";
import { messages } from "@/lib/messages";
import { canManageAirlines } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { starterSegments } from "@/lib/timeline/starter";
import { ATA_CODE, ATD_CODE } from "@/lib/turnaround";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/form";
import {
  insertIndex,
  isLockedCode,
  LOCKED_MILESTONES,
  MILESTONE_FIELDS,
  milestoneSchema,
  moveInOrder,
  TEMPLATE_FIELDS,
  templateNameSchema,
  templatePartsSchema,
  TEMPLATE_PARTS,
  templateSchema,
  templateStructureError,
  type MilestoneData,
  type TemplateFormInput,
} from "@/lib/validation/template";

// Template changes apply to every task that is not completed (tasks read the live
// template); completed tasks keep their snapshot.

const e = messages.templateForm.errors;

export type TemplateFormState = FormState<TemplateFormInput>;
export type TemplateCreateState = FormState<{ name: string; taskTypeId: string; parts: string }>;

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function isAdmin(): Promise<boolean> {
  const user = await getCurrentUser();
  return !!user && canManageAirlines(user);
}

export async function createTemplate(
  airlineId: string,
  _previous: TemplateCreateState,
  formData: FormData,
): Promise<TemplateCreateState> {
  if (!(await isAdmin())) return { message: messages.errors.forbidden };
  const values = formValues(formData, ["name", "taskTypeId", "parts"]);
  const name = templateNameSchema.safeParse(values.name);
  if (!name.success) return { errors: { name: e.name }, values };
  const partsChoice = templatePartsSchema.safeParse(values.parts);
  if (!partsChoice.success) return { errors: { parts: e.templateParts }, values };
  const taskType = values.taskTypeId
    ? await prisma.taskType.findUnique({ where: { id: values.taskTypeId }, select: { id: true } })
    : null;
  if (!taskType) return { errors: { taskTypeId: e.taskType }, values };
  const airline = await prisma.airline.findUnique({ where: { id: airlineId }, select: { iataCode: true } });
  if (!airline) return { message: messages.errors.notFound };
  const parts = TEMPLATE_PARTS[partsChoice.data];

  // A new template starts with the default parameters and the system milestones
  // of its parts: ATA with an arrival part, ATD with a departure part.
  const systemMilestones = DEMO_MILESTONES.filter(
    (m) => isLockedCode(m.code) && (m.part === "ARRIVAL_PART" ? parts.arrival : parts.departure),
  ).map((m, i) => ({ ...m, order: i + 1 }));
  let templateId: string;
  try {
    const template = await prisma.turnaroundTemplate.create({
      data: {
        airlineId,
        taskTypeId: taskType.id,
        arrivalPart: parts.arrival,
        departurePart: parts.departure,
        name: name.data,
        ...DEFAULT_TEMPLATE_PARAMS,
        milestones: { create: systemMilestones },
        segments: { create: starterSegments(airline.iataCode, parts) },
      },
    });
    templateId = template.id;
  } catch (error) {
    if (isUniqueViolation(error)) return { errors: { name: e.nameTaken }, values };
    throw error;
  }
  redirect(`/admin/templates/${templateId}`);
}

export async function updateTemplate(
  templateId: string,
  _previous: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  if (!(await isAdmin())) return { message: messages.errors.forbidden };
  const values = formValues(formData, TEMPLATE_FIELDS);
  const parsed = templateSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  try {
    await prisma.$transaction(async (tx) => {
      await tx.turnaroundTemplate.update({ where: { id: templateId }, data: parsed.data });
      await syncRules(tx, templateId);
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { errors: { name: e.nameTaken }, values };
    throw error;
  }
  refresh();
  return { notice: messages.form.saved };
}

async function loadMilestones(templateId: string) {
  return prisma.milestoneDefinition.findMany({ where: { templateId }, orderBy: { order: "asc" } });
}

/** The parts of the template (docs/spec/jaratok.md, "Feladattípusok"): fixed when it is made. */
async function loadParts(templateId: string) {
  const template = await prisma.turnaroundTemplate.findUnique({
    where: { id: templateId },
    select: { arrivalPart: true, departurePart: true },
  });
  if (!template) throw new ActionError(messages.errors.notFound);
  return { arrival: template.arrivalPart, departure: template.departurePart };
}

/** Validates the whole list before anything is written. */
async function assertStructure(templateId: string, milestones: Parameters<typeof templateStructureError>[0]) {
  const error = templateStructureError(milestones, await loadParts(templateId));
  if (error) throw new ActionError(error);
}

/** The rules made of the template follow it (lib/data/task-rules.ts). */
async function syncRules(tx: Prisma.TransactionClient, templateId: string) {
  const { airlineId } = await tx.turnaroundTemplate.findUniqueOrThrow({ where: { id: templateId }, select: { airlineId: true } });
  await syncAirlineRules(tx, airlineId);
}

async function writeOrder(tx: Prisma.TransactionClient, ids: string[]) {
  for (const [index, id] of ids.entries()) {
    await tx.milestoneDefinition.update({ where: { id }, data: { order: index + 1 } });
  }
}

function parseMilestone(formData: FormData, lockedCode?: string): MilestoneData {
  const values = formValues(formData, MILESTONE_FIELDS);
  const locked = lockedCode ? LOCKED_MILESTONES[lockedCode] : undefined;
  // The locked fields of ATA / ATD are not editable, whatever the request says.
  const input = locked
    ? {
        ...values,
        code: lockedCode!,
        anchor: locked.anchor,
        offsetMinutes: String(locked.offsetMinutes),
        required: locked.required ? "on" : "",
        part: locked.part,
      }
    : values;
  const parsed = milestoneSchema.safeParse(input);
  if (!parsed.success) throw new ActionError(Object.values(fieldErrors(parsed.error))[0]);
  return parsed.data;
}

export async function updateMilestone(
  templateId: string,
  milestoneId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canManageAirlines);
    const milestones = await loadMilestones(templateId);
    const target = milestones.find((m) => m.id === milestoneId);
    if (!target) throw new ActionError(messages.errors.notFound);

    const data = parseMilestone(formData, isLockedCode(target.code) ? target.code : undefined);
    await assertStructure(templateId, milestones.map((m) => (m.id === milestoneId ? { ...m, ...data } : m)));
    await prisma.$transaction(async (tx) => {
      await tx.milestoneDefinition.update({ where: { id: milestoneId }, data });
      await syncRules(tx, templateId);
    });
    refresh();
  });
}

export async function addMilestone(
  templateId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canManageAirlines);
    const milestones = await loadMilestones(templateId);
    const data = parseMilestone(formData);

    const index = insertIndex(milestones, data.part);
    const NEW = "__new__";
    const ids = milestones.map((m) => m.id);
    ids.splice(index, 0, NEW);
    const candidate = [...milestones, { ...data, id: NEW, order: 0 }].map((m) => ({ ...m, order: ids.indexOf(m.id) + 1 }));
    await assertStructure(templateId, candidate);

    await prisma.$transaction(async (tx) => {
      const created = await tx.milestoneDefinition.create({ data: { ...data, templateId, order: index + 1 } });
      await writeOrder(tx, ids.map((id) => (id === NEW ? created.id : id)));
      await syncRules(tx, templateId);
    });
    refresh();
  });
}

export async function moveMilestone(
  templateId: string,
  milestoneId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canManageAirlines);
    const direction = formData.get("direction");
    if (direction !== "up" && direction !== "down") throw new ActionError(messages.errors.invalidInput);

    const milestones = await loadMilestones(templateId);
    const ids = moveInOrder(milestones, milestoneId, direction);
    await assertStructure(templateId, milestones.map((m) => ({ ...m, order: ids.indexOf(m.id) + 1 })));
    await prisma.$transaction(async (tx) => {
      await writeOrder(tx, ids);
      await syncRules(tx, templateId);
    });
    refresh();
  });
}

export async function deleteMilestone(templateId: string, milestoneId: string): Promise<ActionResult> {
  return runAction(async () => {
    await actionUser(canManageAirlines);
    const milestones = await loadMilestones(templateId);
    const target = milestones.find((m) => m.id === milestoneId);
    if (!target) throw new ActionError(messages.errors.notFound);
    if (target.code === ATA_CODE || target.code === ATD_CODE) throw new ActionError(e.lockedMilestone);
    // Milestones with records are kept (docs/spec/jaratok.md, "Sablon és mérföldkövek").
    if ((await prisma.milestoneRecord.count({ where: { milestoneDefinitionId: milestoneId } })) > 0) {
      throw new ActionError(e.hasRecords);
    }

    const remaining = milestones.filter((m) => m.id !== milestoneId);
    await prisma.$transaction(async (tx) => {
      await tx.milestoneDefinition.delete({ where: { id: milestoneId } });
      await writeOrder(tx, remaining.map((m) => m.id));
      await syncRules(tx, templateId);
    });
    refresh();
  });
}

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import type { HandledParts } from "@/generated/prisma/enums";
import { ActionError, actionUser, runAction, type ActionResult } from "@/lib/action";
import { applyTaskRules } from "@/lib/data/task-rules";
import { mentorWarnings } from "@/lib/data/ojt";
import { getTaskView, listFlightTasks, taskAssignment } from "@/lib/data/tasks";
import { loadQualificationContext, taskQualificationWarnings } from "@/lib/data/training";
import { findAssignableAgent } from "@/lib/data/users";
import { prisma } from "@/lib/db";
import { locksAfter } from "@/lib/dispatch/locks";
import { messages } from "@/lib/messages";
import { canAssignTask, canAssignTasks, canAssignToAgent, canManageFlights } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { partsOf } from "@/lib/task-rules/evaluate";
import { agentsOnOtherTasks } from "@/lib/task-types";
import { toLocalDate } from "@/lib/time";
import type { Part } from "@/lib/turnaround";
import { DELAY_FIELDS, delayPartErrors, delaySchema, type DelayFormInput } from "@/lib/validation/delay";
import { FLIGHT_FIELDS, flightSchema, handledPartsSchema, type FlightFormInput } from "@/lib/validation/flight";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/form";

export type FlightFormState = FormState<FlightFormInput>;
export type DelayFormState = FormState<DelayFormInput>;

const e = messages.flightForm.errors;

/**
 * Another flight has the same flight number, operating day and station
 * (docs/spec/uzenetek.md, "Párosítás a járattal").
 */
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function isAllowed(): Promise<boolean> {
  const user = await getCurrentUser();
  return !!user && canManageFlights(user);
}

/** Thrown to undo a flight the rules give no task to. */
class NoTaskError extends Error {}

/** The airline has to be one we handle, or the flight's own. */
async function parse(formData: FormData, ownAirlineId?: string) {
  const values = formValues(formData, FLIGHT_FIELDS);
  const parsed = flightSchema.safeParse(values);
  if (!parsed.success) return { values, state: { errors: fieldErrors(parsed.error), values } };
  const airline = await prisma.airline.findUnique({ where: { id: parsed.data.airlineId }, select: { id: true, handling: true, handledParts: true } });
  if (!airline || (airline.handling === "NO" && airline.id !== ownAirlineId)) return { values, state: { errors: { airlineId: e.airline }, values } };
  return { values, data: parsed.data, airline };
}

/** Whether leaving the others unhandled would hide a recorded part. */
function hidesRecords(handled: HandledParts, recorded: ReadonlySet<Part>): boolean {
  const parts = partsOf(handled);
  return (!parts.arrival && recorded.has("ARRIVAL_PART")) || (!parts.departure && recorded.has("DEPARTURE_PART"));
}

/** What a dropped part takes with it: its estimate and its cancellation. */
const DROPPED_ARRIVAL = {
  eta: null,
  etaSource: null,
  etaNote: null,
  etaRecordedById: null,
  etaRecordedAt: null,
  arrivalCancelled: false,
  arrivalCancelledById: null,
  arrivalCancelledAt: null,
};
const DROPPED_DEPARTURE = {
  etd: null,
  etdSource: null,
  etdNote: null,
  etdRecordedById: null,
  etdRecordedAt: null,
  departureCancelled: false,
  departureCancelledById: null,
  departureCancelledAt: null,
};

/** The daily list to return to: the arrival day, or the departure day of a departure-only flight. */
function listDay(flight: { sta: Date | null; std: Date | null }): string {
  return toLocalDate((flight.sta ?? flight.std)!);
}

/** Creates the flight with the tasks the rules give it (docs/spec/feladat-szabalyok.md, "Kiértékelés"). */
export async function createFlight(_previous: FlightFormState, formData: FormData): Promise<FlightFormState> {
  if (!(await isAllowed())) return { message: messages.errors.forbidden };
  const result = await parse(formData);
  if (!result.data) return result.state;

  let flight;
  try {
    flight = await prisma.$transaction(async (tx) => {
      const created = await tx.flight.create({ data: result.data });
      if ((await applyTaskRules(tx, [created.id])).length > 0) throw new NoTaskError();
      return created;
    });
  } catch (error) {
    if (error instanceof NoTaskError) return { errors: { airlineId: e.noTaskTypes }, values: result.values };
    if (isUniqueViolation(error)) return { message: e.duplicate, values: result.values };
    throw error;
  }
  redirect(`/flights?date=${listDay(flight)}`);
}

export async function updateFlight(
  flightId: string,
  _previous: FlightFormState,
  formData: FormData,
): Promise<FlightFormState> {
  const actor = await getCurrentUser();
  if (!actor || !canManageFlights(actor)) return { message: messages.errors.forbidden };
  const existing = await prisma.flight.findUnique({
    where: { id: flightId },
    select: {
      airlineId: true,
      handledParts: true,
      airline: { select: { handledParts: true } },
      sta: true,
      std: true,
      ata: true,
      atd: true,
      tasks: { select: { records: { select: { milestoneDefinition: { select: { part: true } } } } } },
    },
  });
  if (!existing) return { message: messages.errors.notFound };

  const result = await parse(formData, existing.airlineId);
  if (!result.data) return result.state;

  // Another airline: allowed while nothing is recorded on the flight's tasks
  // (docs/spec/jaratok.md, "Járat"); the rules then decide about them.
  const records = existing.tasks.flatMap((task) => task.records);
  const newAirline = result.data.airlineId !== existing.airlineId;
  if (newAirline && records.length > 0) return { errors: { airlineId: e.airlineLocked }, values: result.values };

  // A part that has already happened (a record, or a time from the external
  // system) cannot be dropped: its milestones would silently disappear.
  const recordedParts = new Set<Part>(records.map((r) => r.milestoneDefinition.part));
  const dropsArrival = !!existing.sta && !result.data.sta;
  const dropsDeparture = !!existing.std && !result.data.std;
  if (dropsArrival && (existing.ata || recordedParts.has("ARRIVAL_PART"))) {
    return { errors: { sta: e.partInUse }, values: result.values };
  }
  if (dropsDeparture && (existing.atd || recordedParts.has("DEPARTURE_PART"))) {
    return { errors: { std: e.partInUse }, values: result.values };
  }

  // Only when it changes: what is hidden already stays as it is.
  const handled = result.data.handledParts ?? result.airline.handledParts;
  if (handled !== (existing.handledParts ?? existing.airline.handledParts) && hidesRecords(handled, recordedParts)) {
    return { errors: { handledParts: messages.handledParts.recorded }, values: result.values };
  }

  const flight = await prisma
    .$transaction(async (tx) => {
      const updated = await tx.flight.update({
        where: { id: flightId },
        data: {
          ...result.data,
          ...(dropsArrival ? DROPPED_ARRIVAL : {}),
          ...(dropsDeparture ? DROPPED_DEPARTURE : {}),
        },
      });
      if (result.data.handledParts !== existing.handledParts) {
        await tx.flightEvent.create({ data: { flightId, kind: "HANDLED_PARTS", handledParts: result.data.handledParts, createdById: actor.id } });
      }
      // A dropped part takes its agent with it (a one-sided task has one agent).
      if (dropsArrival || dropsDeparture) {
        await tx.task.updateMany({
          where: { flightId },
          data: {
            ...(dropsArrival ? { arrivalAgentId: null, arrivalLocked: false } : {}),
            ...(dropsDeparture ? { departureAgentId: null, departureLocked: false } : {}),
          },
        });
      }
      const empty = await applyTaskRules(tx, [flightId]);
      if (newAirline && empty.length > 0) throw new NoTaskError();
      return updated;
    })
    .catch((error: unknown) => {
      if (isUniqueViolation(error)) return "duplicate" as const;
      if (error instanceof NoTaskError) return "noTask" as const;
      throw error;
    });
  if (flight === "duplicate") return { message: e.duplicate, values: result.values };
  if (flight === "noTask") return { errors: { airlineId: e.noTaskTypes }, values: result.values };
  redirect(`/flights?date=${listDay(flight)}`);
}

/**
 * Which parts of the flight we handle, from the daily list
 * (docs/spec/feladat-szabalyok.md, "Adatok"); logged.
 */
export async function setHandledParts(flightId: string, _previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await actionUser(canManageFlights);
    const parsed = handledPartsSchema.safeParse(formData.get("handledParts") ?? undefined);
    if (!parsed.success) throw new ActionError(messages.errors.invalidInput);
    const flight = await prisma.flight.findUnique({
      where: { id: flightId },
      select: {
        handledParts: true,
        airline: { select: { handledParts: true } },
        tasks: { select: { records: { select: { milestoneDefinition: { select: { part: true } } } } } },
      },
    });
    if (!flight) throw new ActionError(messages.errors.notFound);
    const handledParts = parsed.data;
    if (handledParts === flight.handledParts) return;
    const recorded = new Set<Part>(flight.tasks.flatMap((task) => task.records.map((r) => r.milestoneDefinition.part)));
    if (hidesRecords(handledParts ?? flight.airline.handledParts, recorded)) throw new ActionError(messages.handledParts.recorded);
    await prisma.$transaction(async (tx) => {
      await tx.flight.update({ where: { id: flightId }, data: { handledParts } });
      await tx.flightEvent.create({ data: { flightId, kind: "HANDLED_PARTS", handledParts, createdById: actor.id } });
      await applyTaskRules(tx, [flightId]);
    });
    refresh();
  });
}

async function agentIdFrom(formData: FormData, key: string): Promise<string | null> {
  const value = formData.get(key);
  if (typeof value !== "string" || value === "") return null;
  const agent = await findAssignableAgent(value);
  if (!agent) throw new ActionError(messages.assignment.invalidAgent);
  return agent.id;
}

/**
 * Assigns agents to the parts of a task. On a quick turnaround the arrival
 * agent does both parts (time rule 8), so the departure part follows the arrival
 * agent; a one-sided flight has only the agent of its own part (time rule 11).
 */
export async function assignAgents(
  taskId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await actionUser(canAssignTasks);
    const task = await getTaskView(taskId);
    if (!task) throw new ActionError(messages.errors.notFound);
    if (!canAssignTask(actor, taskAssignment(task))) throw new ActionError(messages.errors.forbidden);

    const { kind, shape } = task.timeline;
    const arrivalAgentId = kind === "DEPARTURE_ONLY" ? null : await agentIdFrom(formData, "arrivalAgentId");
    const departureAgentId =
      kind === "ARRIVAL_ONLY"
        ? null
        : shape.type === "QUICK"
          ? arrivalAgentId
          : await agentIdFrom(formData, "departureAgentId");

    // Assigning has to stay inside the actor's scope.
    if (![arrivalAgentId, departureAgentId].every((id) => canAssignToAgent(actor, id))) {
      throw new ActionError(messages.errors.forbidden);
    }

    const current = { arrivalAgentId: task.arrivalAgent?.id ?? null, departureAgentId: task.departureAgent?.id ?? null, ...task.locks };
    const locks = locksAfter(current, { arrivalAgentId, departureAgentId }, shape.type === "QUICK");
    await prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id: taskId }, data: { arrivalAgentId, departureAgentId, ...locks } });
      await applyTaskRules(tx, [task.flight.id]);
    });
    refresh();

    // Warnings, never blocks: different people for the task types of a flight
    // (docs/spec/jaratok.md, "Feladattípusok"), and the qualifications the task
    // needs (docs/spec/kepzes.md, "Követelmények").
    const shared = agentsOnOtherTasks(
      { id: taskId, arrivalAgentId, departureAgentId },
      await listFlightTasks(task.flight.id),
    );
    const updated = await getTaskView(taskId);
    const agentIds = [arrivalAgentId, departureAgentId].filter((id): id is string => !!id);
    const qualification =
      updated && agentIds.length > 0
        ? taskQualificationWarnings(updated, await loadQualificationContext(agentIds))
        : [];
    // A trainee on a part whose new agent may not mentor (docs/spec/kepzes.md,
    // "On the job gyakorlás (OJT)").
    const mentor = updated ? await mentorWarnings(updated, taskAssignment(updated)) : [];
    const warnings = [...(shared.length > 0 ? [messages.board.conflicts.SAME_FLIGHT] : []), ...qualification, ...mentor];
    return { ok: true, warning: warnings.length > 0 ? warnings.join(" · ") : undefined };
  });
}

/**
 * "Késés rögzítése": a new estimated arrival and/or departure on the same
 * flight, with its source. The latest value always counts; the log keeps them all.
 */
export async function recordDelay(
  flightId: string,
  _previous: DelayFormState,
  formData: FormData,
): Promise<DelayFormState> {
  const actor = await getCurrentUser();
  if (!actor || !canManageFlights(actor)) return { message: messages.errors.forbidden };
  const flight = await prisma.flight.findUnique({
    where: { id: flightId },
    select: { sta: true, std: true, arrivalCancelled: true, departureCancelled: true },
  });
  if (!flight) return { message: messages.errors.notFound };

  const values = formValues(formData, DELAY_FIELDS);
  const parsed = delaySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const partErrors = delayPartErrors(parsed.data, flight);
  if (Object.keys(partErrors).length > 0) return { errors: partErrors, values };

  const { eta, etd } = parsed.data;
  const note = parsed.data.note || null;
  const now = new Date();
  await prisma.$transaction([
    prisma.flight.update({
      where: { id: flightId },
      data: {
        ...(eta ? { eta, etaSource: "MANUAL", etaNote: note, etaRecordedById: actor.id, etaRecordedAt: now } : {}),
        ...(etd ? { etd, etdSource: "MANUAL", etdNote: note, etdRecordedById: actor.id, etdRecordedAt: now } : {}),
      },
    }),
    prisma.flightEvent.create({
      data: { flightId, kind: "DELAY", eta, etd, source: "MANUAL", note, createdById: actor.id, createdAt: now },
    }),
  ]);
  refresh();
  return { notice: messages.delay.saved };
}

function isPart(value: unknown): value is Part {
  return value === "ARRIVAL_PART" || value === "DEPARTURE_PART";
}

/**
 * Cancels or restores one part of a flight ("Késés és törlés"). The flight is
 * never deleted, the assignment stays, and both directions are logged.
 */
export async function setPartCancelled(flightId: string, part: Part, cancelled: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await actionUser(canManageFlights);
    if (!isPart(part) || typeof cancelled !== "boolean") throw new ActionError(messages.errors.invalidInput);
    const flight = await prisma.flight.findUnique({
      where: { id: flightId },
      select: { sta: true, std: true, arrivalCancelled: true, departureCancelled: true },
    });
    if (!flight) throw new ActionError(messages.errors.notFound);

    const arrival = part === "ARRIVAL_PART";
    if (!(arrival ? flight.sta : flight.std)) throw new ActionError(messages.assignment.missingPart);
    if ((arrival ? flight.arrivalCancelled : flight.departureCancelled) === cancelled) return;

    const now = new Date();
    const by = cancelled ? actor.id : null;
    const at = cancelled ? now : null;
    await prisma.$transaction([
      prisma.flight.update({
        where: { id: flightId },
        data: arrival
          ? { arrivalCancelled: cancelled, arrivalCancelledById: by, arrivalCancelledAt: at }
          : { departureCancelled: cancelled, departureCancelledById: by, departureCancelledAt: at },
      }),
      prisma.flightEvent.create({
        data: { flightId, kind: cancelled ? "CANCEL" : "RESTORE", part, createdById: actor.id, createdAt: now },
      }),
    ]);
    refresh();
  });
}

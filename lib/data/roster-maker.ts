import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { listPlanningTasks, daysOf, getPlanningSettings, windowsByDay } from "@/lib/data/planning";
import { listPublicationsInRange, lockRoster, publishRange } from "@/lib/data/publications";
import { getRosterSettings, loadCalendar } from "@/lib/data/roster-settings";
import type { TaskView } from "@/lib/data/tasks";
import { dayText, dayValue, loadQualificationContext, type QualificationContext } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import type { PlanWindow } from "@/lib/planning/input";
import { daysBetween, latestPassed, usableOn } from "@/lib/qualifications";
import { isPublished } from "@/lib/roster";
import type { Rhythm, RosterPerson } from "@/lib/rostering/assign";
import { frameMinutes, frameOf, leaveMinutes, workMinutesOf, type WorkShift } from "@/lib/rostering/labour";
import { daysOfLeaves } from "@/lib/rostering/leave";
import { LABOUR } from "@/lib/rostering/limits";
import { rosterSteps, type Roster } from "@/lib/rostering/roster";
import { dueSteps, monthOf, monthRange, type MonthState } from "@/lib/rostering/schedule";
import { moveWindows } from "@/lib/rostering/slots";
import type { CalendarDays } from "@/lib/rostering/holidays";
import { flightsPerDay, SOURCE_WEEKS, sourceDays } from "@/lib/rostering/source";
import { inSteps } from "@/lib/rostering/steps";
import type { Renewal } from "@/lib/rostering/training";
import { getSettings } from "@/lib/settings";
import { BUD_STATION_ID } from "@/lib/stations";
import { addDays, localDayRange, toLocalDate } from "@/lib/time";

// The database side of the roster maker (docs/spec/beosztas-keszito.md). The
// calculation is pure (lib/rostering); this file loads, saves and runs it.

/** The segment type of the training days; without it the first active non-operative one. */
const TRAINING_CODE = "TRN";

export type RosterRunError = "past" | "nothingOpen" | "noPeople" | "noSegmentType" | "changed";
export class RosterRunFailure extends Error {
  constructor(readonly reason: RosterRunError) {
    super(reason);
  }
}

/** What a run could not do, kept with the month. */
export interface MonthNotes {
  unplaced: { personId: string; trainingIds: string[]; validUntil: string }[];
  skipped: { personId: string; day: string; reason: string }[];
  /** Agents without working time settings: they get no shift. */
  withoutSettings: string[];
}

/** The planned time of a shift: from its first segment to its last. */
interface StoredShift extends WorkShift {
  userId: string;
  layer: "DRAFT" | "PUBLISHED" | "ACTUAL";
  madeByRosterMaker: boolean;
  training: boolean;
  operative: boolean;
  trainingIds: string[];
}

/** The shifts that start in the days, of the draft and the actual layer. */
export async function loadRosterShifts(first: string, last: string): Promise<StoredShift[]> {
  const rows = await prisma.shift.findMany({
    where: {
      layer: { in: ["DRAFT", "ACTUAL"] },
      segments: { some: { start: { gte: localDayRange(addDays(first, -1)).start, lt: localDayRange(addDays(last, 1)).end } } },
    },
    select: {
      userId: true,
      layer: true,
      rosterDayId: true,
      segments: { select: { start: true, end: true, segmentType: { select: { operative: true } }, trainings: { select: { trainingId: true } } } },
    },
  });
  return rows
    .filter((row) => row.segments.length > 0)
    .map((row) => {
      const start = new Date(Math.min(...row.segments.map((s) => s.start.getTime())));
      const operative = row.segments.some((s) => s.segmentType.operative);
      return {
        userId: row.userId,
        layer: row.layer,
        madeByRosterMaker: row.rosterDayId !== null,
        day: toLocalDate(start),
        start,
        end: new Date(Math.max(...row.segments.map((s) => s.end.getTime()))),
        operative,
        training: !operative,
        trainingIds: row.segments.flatMap((s) => s.trainings.map((t) => t.trainingId)),
      };
    })
    .filter((shift) => shift.day >= first && shift.day <= last);
}

/** The shifts that count: the actual ones of a published day, the draft of the others. */
export function countingShifts<S extends { day: string; layer: string }>(shifts: readonly S[], published: (day: string) => boolean): S[] {
  return shifts.filter((shift) => shift.layer === (published(shift.day) ? "ACTUAL" : "DRAFT"));
}

export async function publishedDays(first: string, last: string): Promise<Set<string>> {
  const publications = await listPublicationsInRange(first, last);
  return new Set(daysOf(first, last).filter((day) => isPublished(day, publications)));
}

/** The active agents with their working time settings. */
export async function listWorkers() {
  return prisma.user.findMany({
    where: { active: true, teamId: { not: null } },
    select: {
      id: true,
      name: true,
      team: { select: { name: true } },
      workSettings: { include: { fixedDays: { orderBy: { weekday: "asc" } } } },
    },
    orderBy: { name: "asc" },
  });
}
export type Worker = Awaited<ReturnType<typeof listWorkers>>[number];

/** The rhythm of the settings; a 3-2 without its first day cannot be planned. */
export function rhythmOf(settings: NonNullable<Worker["workSettings"]>): Rhythm | null {
  if (settings.rhythm === "FIXED") {
    return { kind: "FIXED", days: settings.fixedDays.map((d) => ({ weekday: d.weekday, start: d.startMinutes, end: d.endMinutes })) };
  }
  return settings.cycleStart ? { kind: "THREE_TWO", cycleStart: dayText(settings.cycleStart) } : null;
}

/** The approved leave that touches the days, per person. */
export async function approvedLeave(first: string, last: string): Promise<Map<string, Set<string>>> {
  const rows = await prisma.leaveRequest.findMany({
    where: { status: "APPROVED", firstDay: { lte: dayValue(last) }, lastDay: { gte: dayValue(first) } },
    select: { userId: true, firstDay: true, lastDay: true },
  });
  const byUser = new Map<string, { firstDay: string; lastDay: string }[]>();
  for (const row of rows) byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), { firstDay: dayText(row.firstDay), lastDay: dayText(row.lastDay) }]);
  return new Map([...byUser].map(([userId, leaves]) => [userId, daysOfLeaves(leaves)]));
}

/**
 * The windows the places of each day are made from
 * (docs/spec/beosztas-keszito.md, "A beosztás elkészítése"): the day's own
 * flights when the schedule import has them, else those of the past day that
 * stands for it (lib/rostering/source.ts). Of that day a task that is not
 * needed any more does not count, whoever had it (docs/tervek/szerver.md, "A
 * mintanap").
 */
async function loadWindows(first: string, last: string, today: string, context: QualificationContext, calendar: CalendarDays) {
  const windowsOn = async (day: string, keep: (task: TaskView) => boolean = () => true) =>
    windowsByDay((await listPlanningTasks(day, day)).filter(keep), [day], context).get(day)!;
  const samples = new Map<string, Promise<PlanWindow[]>>();
  const sampleOn = (day: string) => {
    const found = samples.get(day) ?? windowsOn(day, (task) => !task.surplus);
    samples.set(day, found);
    return found;
  };
  const past = { gte: localDayRange(addDays(today, -7 * SOURCE_WEEKS)).start, lt: localDayRange(today).start };
  const flights = flightsPerDay(
    await prisma.flight.findMany({
      where: { OR: [{ sta: past }, { std: past }] },
      select: { sta: true, std: true, arrivalCancelled: true, departureCancelled: true },
    }),
  );
  const imported = await prisma.flight.findMany({
    where: {
      source: "IMPORT",
      OR: [
        { sta: { gte: localDayRange(first).start, lt: localDayRange(last).end } },
        { std: { gte: localDayRange(first).start, lt: localDayRange(last).end } },
      ],
    },
    select: { sta: true, std: true },
  });
  const scheduled = new Set(imported.flatMap((f) => [f.sta, f.std]).filter((d): d is Date => !!d).map(toLocalDate));

  const windows = new Map<string, PlanWindow[]>();
  const sources = new Map<string, string>();
  for (const day of daysOf(first, last)) {
    if (day < today || scheduled.has(day)) {
      const own = await windowsOn(day);
      windows.set(day, own);
      if (own.length > 0) sources.set(day, day);
      continue;
    }
    windows.set(day, []);
    for (const source of sourceDays(day, today, calendar, flights)) {
      const found = await sampleOn(source);
      if (found.length === 0) continue;
      windows.set(day, moveWindows(found, daysBetween(source, day)));
      sources.set(day, source);
      break;
    }
  }
  return { windows, sources };
}

export interface RosterRunResult {
  /** The days it wrote. */
  days: number;
  firstDay: string;
  shifts: number;
  training: number;
  unnamed: number;
}

/**
 * Makes the draft of a month and saves it. The days already published, planned
 * by hand, or past stay as they are; the rest is replaced. Throws
 * RosterRunFailure when nothing can be made.
 */
export async function runRosterMaker(month: string, options: { userId: string | null; now: Date }): Promise<RosterRunResult> {
  const { first, last } = monthRange(month);
  const today = toLocalDate(options.now);
  if (last <= today) throw new RosterRunFailure("past");
  const { settings } = await getRosterSettings();
  const frame = frameOf(month, settings.frameMonths);

  const [calendar, { settings: planning, segmentTypeId }, { expiryWarningDays }, types, workers, leave, marked, context] = await Promise.all([
    loadCalendar(),
    getPlanningSettings(),
    getSettings(),
    prisma.segmentType.findMany({ where: { active: true }, select: { id: true, code: true, operative: true }, orderBy: { code: "asc" } }),
    listWorkers(),
    approvedLeave(frame.first, last),
    prisma.rosterDay.findMany({ where: { stationId: BUD_STATION_ID, handPlanned: true, date: { gte: dayValue(first), lte: dayValue(last) } }, select: { date: true } }),
    loadQualificationContext(null),
  ]);
  const shiftType = types.find((t) => t.id === segmentTypeId && t.operative) ?? types.find((t) => t.operative);
  const trainingType = types.find((t) => t.code === TRAINING_CODE && !t.operative) ?? types.find((t) => !t.operative);
  if (!shiftType || !trainingType) throw new RosterRunFailure("noSegmentType");

  // The shifts around the month: the days in a row, the rests, the frame, and the trainings already planned.
  const from = [frame.first, addDays(first, -LABOUR.maxConsecutiveDays - 1), addDays(today, -60)].sort()[0];
  const to = addDays(last, expiryWarningDays);
  const [stored, published] = await Promise.all([loadRosterShifts(from, to), publishedDays(from, to)]);
  const counting = countingShifts(stored, (day) => published.has(day));
  const byHand = new Set([...marked.map((d) => dayText(d.date)), ...counting.filter((s) => s.layer === "DRAFT" && !s.madeByRosterMaker).map((s) => s.day)]);
  const open = new Set(daysOf(first, last).filter((day) => day > today && !published.has(day) && !byHand.has(day)));
  if (open.size === 0) throw new RosterRunFailure("nothingOpen");
  const kept = counting.filter((shift) => !open.has(shift.day));

  // What renews a qualification, and the days a training of it is planned.
  const trainings = await prisma.training.findMany({ where: { qualification: { active: true } }, select: { id: true, qualificationId: true, records: { where: { passed: true }, select: { id: true } } } });
  const trainingOfRecord = new Map(trainings.flatMap((t) => t.records.map((r) => [r.id, t] as const)));
  const qualificationOf = new Map(trainings.map((t) => [t.id, t.qualificationId!]));
  const active = [...new Set(qualificationOf.values())].sort();

  const people: RosterPerson[] = [];
  const renewals = new Map<string, Renewal[]>();
  const withoutSettings: string[] = [];
  for (const worker of workers) {
    const rhythm = worker.workSettings && rhythmOf(worker.workSettings);
    if (!worker.workSettings || !rhythm) {
      withoutSettings.push(worker.id);
      continue;
    }
    const own = kept.filter((s) => s.userId === worker.id);
    const leaveDays = leave.get(worker.id) ?? new Set<string>();
    const { weeklyHours } = worker.workSettings;
    // Up to the end of the month, less the leave and what the earlier months of the frame had.
    const targetMinutes =
      frameMinutes(frame.first, last, weeklyHours, calendar) -
      leaveMinutes(leaveDays, frame.first, last, weeklyHours, calendar) -
      own.filter((s) => s.day >= frame.first && s.day < first).reduce((sum, s) => sum + workMinutesOf(s, settings), 0);
    const records = context.recordsOf(worker.id);
    const held = own.filter((s) => s.training && s.day > today).flatMap((s) => s.trainingIds.map((id) => ({ day: s.day, qualificationId: qualificationOf.get(id) })));
    const usable = new Map<string, Set<string>>();
    people.push({
      id: worker.id,
      partTime: worker.workSettings.employment === "PART_TIME",
      rhythm,
      preference: worker.workSettings.preference,
      leaveDays,
      committed: own.map(({ day, start, end }) => ({ day, start, end })),
      trainingDays: new Set(own.filter((s) => s.training).map((s) => s.day)),
      targetMinutes,
      qualificationsOn: (day) => {
        const found = usable.get(day) ?? new Set([...usableOn(records, day), ...held.filter((h) => h.qualificationId && h.day < day).map((h) => h.qualificationId!)]);
        usable.set(day, found);
        return found;
      },
    });
    renewals.set(
      worker.id,
      active.flatMap((qualificationId) => {
        const record = latestPassed(records, qualificationId);
        const training = record && trainingOfRecord.get(record.id);
        if (!record?.validUntil || !training) return [];
        // Its own draft of a later month does not count: that one can be made again, and what is due now would be late there.
        const planned = own
          .filter((s) => !(s.day > last && s.layer === "DRAFT" && s.madeByRosterMaker))
          .filter((s) => s.trainingIds.some((id) => qualificationOf.get(id) === qualificationId))
          .map((s) => s.day);
        return [{ qualificationId, trainingId: training.id, validUntil: record.validUntil, planned }];
      }),
    );
  }
  if (people.length === 0) throw new RosterRunFailure("noPeople");

  const { windows, sources } = await loadWindows(addDays(first, -1), addDays(last, 1), today, context, calendar);
  const roster = await inSteps(
    rosterSteps({
      first,
      last,
      open,
      people,
      renewalsOf: (id) => renewals.get(id) ?? [],
      windows,
      minimums: settings.minimums,
      labour: settings,
      planning,
      warningDays: expiryWarningDays,
      calendar,
    }),
  );
  await saveRoster(month, roster, { open, sources, withoutSettings, shiftTypeId: shiftType.id, trainingTypeId: trainingType.id, ...options });
  return {
    days: open.size,
    firstDay: [...open].sort()[0],
    shifts: roster.slots.filter((s) => s.userId).length,
    training: roster.training.length,
    unnamed: roster.slots.filter((s) => !s.userId).length,
  };
}

async function saveRoster(
  month: string,
  roster: Roster,
  save: { open: ReadonlySet<string>; sources: ReadonlyMap<string, string>; withoutSettings: string[]; shiftTypeId: string; trainingTypeId: string; userId: string | null; now: Date },
): Promise<void> {
  const open = [...save.open].sort();
  const station = { stationId: BUD_STATION_ID };
  await prisma.$transaction(
    async (tx) => {
      await lockRoster(tx);
      // Published or planned by hand while it was calculated: nothing is written over that.
      const span = { gte: localDayRange(open[0]).start, lt: localDayRange(open.at(-1)!).end };
      const publications = await tx.publication.findMany({ where: { startDate: { lt: span.lt }, endDate: { gte: span.gte } }, select: { startDate: true, endDate: true } });
      const days = await tx.rosterDay.findMany({ where: { ...station, date: { in: open.map(dayValue) } }, select: { id: true, date: true, handPlanned: true } });
      const strange = await tx.shift.findMany({
        where: { layer: "DRAFT", rosterDayId: null, segments: { some: { start: span } } },
        select: { segments: { select: { start: true }, orderBy: { start: "asc" }, take: 1 } },
      });
      if (
        open.some((day) => isPublished(day, publications)) ||
        days.some((day) => day.handPlanned) ||
        strange.some((shift) => save.open.has(toLocalDate(shift.segments[0].start)))
      ) {
        throw new RosterRunFailure("changed");
      }

      const idOf = new Map(days.map((day) => [dayText(day.date), day.id]));
      await tx.shift.deleteMany({ where: { layer: "DRAFT", rosterDayId: { in: [...idOf.values()] } } });
      await tx.rosterSlot.deleteMany({ where: { dayId: { in: [...idOf.values()] } } });
      for (const day of open) {
        const data = { calculatedAt: save.now, sourceDate: save.sources.has(day) ? dayValue(save.sources.get(day)!) : null };
        const row = await tx.rosterDay.upsert({
          where: { stationId_date: { ...station, date: dayValue(day) } },
          create: { ...station, date: dayValue(day), ...data },
          update: data,
          select: { id: true },
        });
        idOf.set(day, row.id);
      }
      await tx.rosterSlot.createMany({
        data: roster.slots.map((slot) => ({
          dayId: idOf.get(slot.day)!,
          number: slot.number,
          kind: slot.kind,
          daypart: slot.daypart,
          start: slot.start,
          end: slot.end,
          busyMinutes: Math.round(slot.busyMinutes),
          requires: slot.requires,
          userId: slot.userId,
          ...(slot.userId ? {} : { reasons: slot.reasons as Prisma.InputJsonValue }),
        })),
      });

      const shifts: Prisma.ShiftCreateManyInput[] = [];
      const segments: Prisma.ShiftSegmentCreateManyInput[] = [];
      const links: Prisma.ShiftSegmentTrainingCreateManyInput[] = [];
      const add = (userId: string, shift: WorkShift, segmentTypeId: string, trainingIds: readonly string[] | null) => {
        const shiftId = randomUUID();
        const segmentId = randomUUID();
        shifts.push({ id: shiftId, userId, layer: "DRAFT", rosterDayId: idOf.get(shift.day)! });
        // The training is a block of the daily assignment (docs/spec/beosztas-keszito.md, "TRN nap a lejáró jogosításhoz").
        segments.push({ id: segmentId, shiftId, start: shift.start, end: shift.end, segmentTypeId, createBlock: trainingIds !== null });
        for (const trainingId of trainingIds ?? []) links.push({ segmentId, trainingId });
      };
      for (const slot of roster.slots) if (slot.userId) add(slot.userId, slot, save.shiftTypeId, null);
      for (const { personId, shift, trainingIds } of roster.training) add(personId, shift, save.trainingTypeId, trainingIds);
      await tx.shift.createMany({ data: shifts });
      await tx.shiftSegment.createMany({ data: segments });
      await tx.shiftSegmentTraining.createMany({ data: links });

      const notes: MonthNotes = { unplaced: roster.unplaced, skipped: roster.skipped, withoutSettings: save.withoutSettings };
      const made = { madeAt: save.now, madeById: save.userId, notes: notes as unknown as Prisma.InputJsonValue };
      await tx.rosterMonth.upsert({
        where: { stationId_month: { ...station, month: dayValue(`${month}-01`) } },
        create: { ...station, month: dayValue(`${month}-01`), ...made },
        update: made,
      });
    },
    { timeout: 120_000, maxWait: 30_000 },
  );
}

/** Publishes what is not published yet of a month, in the name of the monthly run. */
export async function publishMonth(month: string): Promise<number> {
  const { first, last } = monthRange(month);
  const published = await publishedDays(first, last);
  const days = daysOf(first, last).filter((day) => !published.has(day));
  let shifts = 0;
  while (days.length > 0) {
    const start = days.shift()!;
    let end = start;
    while (days[0] === addDays(end, 1)) end = days.shift()!;
    const result = await publishRange(start, end, null);
    if (result.ok) shifts += result.shifts;
  }
  return shifts;
}

export async function monthStates(): Promise<Map<string, MonthState>> {
  const rows = await prisma.rosterMonth.findMany({ where: { stationId: BUD_STATION_ID }, select: { month: true, madeAt: true, draftedAt: true, publishedAt: true } });
  return new Map(rows.map((row) => [monthOf(dayText(row.month)), { made: row.madeAt !== null, drafted: row.draftedAt !== null, published: row.publishedAt !== null }]));
}

export interface MonthlyStep {
  month: string;
  step: "DRAFT" | "PUBLISH";
  shifts: number;
}

/** Whatever the monthly run has to do now; nothing while it is switched off. */
export async function runMonthly(now: Date): Promise<MonthlyStep[]> {
  const { monthly } = await getRosterSettings();
  if (!monthly.enabled || !monthly.enabledAt) return [];
  const done: MonthlyStep[] = [];
  const station = { stationId: BUD_STATION_ID };
  for (const { month, step } of dueSteps(now, monthly.enabledAt, await monthStates())) {
    let shifts = 0;
    if (step === "DRAFT") {
      try {
        shifts = (await runRosterMaker(month, { userId: null, now })).shifts;
      } catch (error) {
        // Everything is planned by hand or published already: the draft is as it should be.
        if (!(error instanceof RosterRunFailure && error.reason === "nothingOpen")) throw error;
      }
    } else {
      shifts = await publishMonth(month);
    }
    const data = step === "DRAFT" ? { draftedAt: now } : { publishedAt: now };
    const key = { ...station, month: dayValue(`${month}-01`) };
    await prisma.rosterMonth.upsert({ where: { stationId_month: key }, create: { ...key, ...data }, update: data });
    done.push({ month, step, shifts });
  }
  if (monthly.lastErrorAt) await prisma.rosterSetting.update({ where: station, data: { lastErrorAt: null } });
  return done;
}

export async function markMonthlyError(now: Date): Promise<void> {
  await prisma.rosterSetting.updateMany({ where: { stationId: BUD_STATION_ID }, data: { lastErrorAt: now } });
}

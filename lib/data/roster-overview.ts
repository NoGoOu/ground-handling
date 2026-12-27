import type { RosterSlotKind } from "@/generated/prisma/client";
import { daysOf } from "@/lib/data/planning";
import { approvedLeave, countingShifts, listWorkers, loadRosterShifts, publishedDays, rhythmOf, type MonthNotes } from "@/lib/data/roster-maker";
import { getRosterSettings, loadCalendar } from "@/lib/data/roster-settings";
import { dayText, dayValue } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { BLOCKERS, type Blocker } from "@/lib/rostering/assign";
import { daypartOf } from "@/lib/rostering/daypart";
import { frameOf } from "@/lib/rostering/labour";
import { LABOUR } from "@/lib/rostering/limits";
import { summarize, type PersonSummary } from "@/lib/rostering/overview";
import { monthRange } from "@/lib/rostering/schedule";
import type { Daypart } from "@/lib/rostering/settings";
import { BUD_STATION_ID } from "@/lib/stations";
import { addDays } from "@/lib/time";

// The monthly overview of the roster maker (docs/tervek/beosztas-keszito.md, "Felület").

export interface OverviewCell {
  start: Date;
  end: Date;
  daypart: Daypart;
  training: boolean;
}

export interface OverviewRow {
  id: string;
  name: string;
  team: string | null;
  /** By day; the shifts of the draft, or the actual ones of a published day. */
  cells: Map<string, OverviewCell[]>;
  leaveDays: ReadonlySet<string>;
  /** Null without working time settings. */
  summary: PersonSummary | null;
}

export interface OverviewDay {
  day: string;
  state: "PUBLISHED" | "HAND" | "MADE" | "NONE";
  /** The places the roster maker calculated; null when the day is not its own. */
  positions: number | null;
  unnamed: number;
  minimumMissing: boolean;
  people: number;
  training: number;
  sourceDay: string | null;
}

export interface UnnamedSlot {
  id: string;
  day: string;
  start: Date;
  end: Date;
  kind: RosterSlotKind;
  requires: string[];
  reasons: { reason: Blocker; count: number }[];
}

export interface MonthOverview {
  days: OverviewDay[];
  rows: OverviewRow[];
  unnamed: UnnamedSlot[];
  made: { at: Date; by: string | null } | null;
  notes: MonthNotes | null;
  trainingNames: Map<string, string>;
}

export async function loadMonthOverview(month: string): Promise<MonthOverview> {
  const { first, last } = monthRange(month);
  const { settings } = await getRosterSettings();
  const frame = frameOf(month, settings.frameMonths);
  const from = addDays(frame.first, -LABOUR.maxConsecutiveDays - 1);
  const [workers, stored, published, leave, calendar, rosterDays, row] = await Promise.all([
    listWorkers(),
    loadRosterShifts(from, last),
    publishedDays(from, last),
    approvedLeave(frame.first, last),
    loadCalendar(),
    prisma.rosterDay.findMany({
      where: { stationId: BUD_STATION_ID, date: { gte: dayValue(first), lte: dayValue(last) } },
      include: { slots: { orderBy: { number: "asc" } } },
    }),
    prisma.rosterMonth.findUnique({
      where: { stationId_month: { stationId: BUD_STATION_ID, month: dayValue(first) } },
      select: { madeAt: true, notes: true, madeBy: { select: { name: true } } },
    }),
  ]);
  const shifts = countingShifts(stored, (day) => published.has(day));
  const byPerson = Map.groupBy(shifts, (s) => s.userId);

  const rows = workers.map((worker): OverviewRow => {
    const own = byPerson.get(worker.id) ?? [];
    const leaveDays = leave.get(worker.id) ?? new Set<string>();
    const rhythm = worker.workSettings && rhythmOf(worker.workSettings);
    const cells = new Map<string, OverviewCell[]>();
    for (const s of own) if (s.day >= first) cells.set(s.day, [...(cells.get(s.day) ?? []), { start: s.start, end: s.end, daypart: daypartOf(s.start), training: s.training }]);
    return {
      id: worker.id,
      name: worker.name,
      team: worker.team?.name ?? null,
      cells,
      leaveDays,
      summary:
        worker.workSettings && rhythm
          ? summarize(
              { partTime: worker.workSettings.employment === "PART_TIME", weeklyHours: worker.workSettings.weeklyHours, rhythm, preference: worker.workSettings.preference, leaveDays },
              own,
              { frameFirst: frame.first, first, last },
              settings,
              calendar,
            )
          : null,
    };
  });

  const byDay = new Map(rosterDays.map((day) => [dayText(day.date), day]));
  const inMonth = Map.groupBy(shifts, (s) => s.day);
  const days = daysOf(first, last).map((day): OverviewDay => {
    const made = byDay.get(day);
    const own = made?.calculatedAt && !made.handPlanned ? made : null;
    const working = inMonth.get(day) ?? [];
    const missing = own?.slots.filter((slot) => !slot.userId) ?? [];
    return {
      day,
      state: published.has(day) ? "PUBLISHED" : made?.handPlanned ? "HAND" : own ? "MADE" : "NONE",
      positions: own ? own.slots.length : null,
      unnamed: missing.length,
      minimumMissing: missing.some((slot) => slot.kind === "MINIMUM"),
      people: new Set(working.filter((s) => !s.training).map((s) => s.userId)).size,
      training: new Set(working.filter((s) => s.training).map((s) => s.userId)).size,
      sourceDay: own?.sourceDate ? dayText(own.sourceDate) : null,
    };
  });

  const nameless = rosterDays
    .filter((day) => !day.handPlanned)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .flatMap((day) => day.slots.filter((slot) => !slot.userId).map((slot) => ({ day: dayText(day.date), slot })));
  const notes = (row?.notes as unknown as MonthNotes | null) ?? null;
  const [qualifications, trainings] = await Promise.all([
    prisma.qualification.findMany({ where: { id: { in: [...new Set(nameless.flatMap(({ slot }) => slot.requires))] } }, select: { id: true, code: true } }),
    prisma.training.findMany({ where: { id: { in: notes?.unplaced.flatMap((u) => u.trainingIds) ?? [] } }, select: { id: true, name: true } }),
  ]);
  const codeOf = new Map(qualifications.map((q) => [q.id, q.code]));

  return {
    days,
    rows,
    unnamed: nameless.map(({ day, slot }) => {
      const reasons = (slot.reasons ?? {}) as Partial<Record<Blocker, number>>;
      return {
        id: slot.id,
        day,
        start: slot.start,
        end: slot.end,
        kind: slot.kind,
        requires: slot.requires.map((id) => codeOf.get(id) ?? "?").sort(),
        reasons: BLOCKERS.flatMap((reason) => (reasons[reason] ? [{ reason, count: reasons[reason] }] : [])).sort((a, b) => b.count - a.count),
      };
    }),
    made: row?.madeAt ? { at: row.madeAt, by: row.madeBy?.name ?? null } : null,
    notes,
    trainingNames: new Map(trainings.map((training) => [training.id, training.name])),
  };
}

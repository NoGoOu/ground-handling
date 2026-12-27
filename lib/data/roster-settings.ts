import { dayText, dayValue } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import type { CalendarDayKind, CalendarDays } from "@/lib/rostering/holidays";
import { DEFAULT_ROSTER_SETTINGS, type RosterSettings } from "@/lib/rostering/settings";
import { BUD_STATION_ID } from "@/lib/stations";
import type { WorkerData } from "@/lib/validation/roster-maker";

// The settings of the roster maker (docs/tervek/beosztas-keszito.md); the
// station is BUD for now (docs/tervek/14-tobb-allomas.md).

export interface RosterSwitch {
  enabled: boolean;
  enabledAt: Date | null;
  lastErrorAt: Date | null;
}

/** The defaults until the settings are first saved. */
export async function getRosterSettings(): Promise<{ settings: RosterSettings; monthly: RosterSwitch }> {
  const [row, minimums] = await Promise.all([
    prisma.rosterSetting.findUnique({ where: { stationId: BUD_STATION_ID } }),
    prisma.daypartMinimum.findMany({ where: { stationId: BUD_STATION_ID }, select: { weekday: true, daypart: true, people: true } }),
  ]);
  return {
    settings: {
      dailyRestMinutes: row?.dailyRestMinutes ?? DEFAULT_ROSTER_SETTINGS.dailyRestMinutes,
      frameMonths: row?.frameMonths ?? DEFAULT_ROSTER_SETTINGS.frameMonths,
      breakIsWork: row?.breakIsWork ?? DEFAULT_ROSTER_SETTINGS.breakIsWork,
      // Saved together, all of them, so an empty table means never saved.
      minimums: minimums.length > 0 ? minimums : DEFAULT_ROSTER_SETTINGS.minimums,
    },
    monthly: { enabled: row?.enabled ?? false, enabledAt: row?.enabledAt ?? null, lastErrorAt: row?.lastErrorAt ?? null },
  };
}

export async function saveRosterSettings(settings: RosterSettings): Promise<void> {
  const { minimums, ...data } = settings;
  const where = { stationId: BUD_STATION_ID };
  await prisma.$transaction([
    prisma.rosterSetting.upsert({ where, create: { ...where, ...data }, update: data }),
    prisma.daypartMinimum.deleteMany({ where }),
    prisma.daypartMinimum.createMany({ data: minimums.map((m) => ({ ...where, ...m })) }),
  ]);
}

/** On from now: what fell due earlier is not made up for. */
export async function switchMonthlyRun(enabled: boolean, now: Date): Promise<void> {
  const where = { stationId: BUD_STATION_ID };
  const data = { enabled, enabledAt: enabled ? now : null, lastErrorAt: null };
  await prisma.rosterSetting.upsert({ where, create: { ...where, ...data }, update: data });
}

export async function listCalendarDays(): Promise<{ date: string; kind: CalendarDayKind; name: string | null }[]> {
  const rows = await prisma.calendarDay.findMany({ orderBy: { date: "asc" } });
  return rows.map((row) => ({ date: dayText(row.date), kind: row.kind, name: row.name }));
}

export async function loadCalendar(): Promise<CalendarDays> {
  return new Map((await listCalendarDays()).map((day) => [day.date, day.kind]));
}

export async function addCalendarDay({ date, kind, name }: { date: string; kind: CalendarDayKind; name: string }): Promise<void> {
  const data = { kind, name: name || null };
  await prisma.calendarDay.upsert({ where: { date: dayValue(date) }, create: { date: dayValue(date), ...data }, update: data });
}

export async function removeCalendarDay(date: string): Promise<void> {
  await prisma.calendarDay.deleteMany({ where: { date: dayValue(date) } });
}

/** The working time settings of a person; null when they have none. */
export async function getWorker(userId: string): Promise<WorkerData | null> {
  const row = await prisma.workSettings.findUnique({ where: { userId }, include: { fixedDays: { orderBy: { weekday: "asc" } } } });
  return (
    row && {
      employment: row.employment,
      weeklyHours: row.weeklyHours,
      rhythm: row.rhythm,
      cycleStart: row.cycleStart && dayText(row.cycleStart),
      preference: row.preference,
      note: row.note,
      fixedDays: row.fixedDays.map(({ weekday, startMinutes, endMinutes }) => ({ weekday, startMinutes, endMinutes })),
    }
  );
}

/** False when the person is not an agent: agents are the users who belong to a team. */
export async function saveWorker(userId: string, worker: WorkerData): Promise<boolean> {
  const { fixedDays, cycleStart, ...plain } = worker;
  const data = { ...plain, cycleStart: cycleStart === null ? null : dayValue(cycleStart) };
  return prisma.$transaction(async (tx) => {
    if (!(await tx.user.findFirst({ where: { id: userId, teamId: { not: null } }, select: { id: true } }))) return false;
    await tx.workSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    await tx.fixedWorkDay.deleteMany({ where: { userId } });
    await tx.fixedWorkDay.createMany({ data: fixedDays.map((day) => ({ userId, ...day })) });
    return true;
  });
}

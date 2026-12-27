import { dayText } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import type { CalendarDayKind, CalendarDays } from "@/lib/rostering/holidays";
import { DEFAULT_ROSTER_SETTINGS, type RosterSettings } from "@/lib/rostering/settings";
import { BUD_STATION_ID } from "@/lib/stations";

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

import type { Prisma } from "@/generated/prisma/client";
import { dayValue } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { BUD_STATION_ID } from "@/lib/stations";
import { localDayRange, toLocalDate } from "@/lib/time";

// The days whose draft the planner took over (docs/spec/beosztas-keszito.md,
// "A beosztás elkészítése"): the roster maker leaves them alone.

const keyOf = (day: string) => ({ stationId: BUD_STATION_ID, date: dayValue(day) });

export async function markHandPlanned(tx: Prisma.TransactionClient, days: Iterable<string>): Promise<void> {
  for (const day of new Set(days)) {
    const key = keyOf(day);
    await tx.rosterDay.upsert({ where: { stationId_date: key }, create: { ...key, handPlanned: true }, update: { handPlanned: true } });
  }
}

/** Gives a day back to the roster maker: its next run replaces the whole draft of it. */
export const giveBackDay = (day: string): Promise<void> => prisma.$transaction((tx) => giveBackDays(tx, [day]));

export async function giveBackDays(tx: Prisma.TransactionClient, days: Iterable<string>): Promise<void> {
  for (const day of days) {
    const key = keyOf(day);
    const { start, end } = localDayRange(day);
    const { id } = await tx.rosterDay.upsert({ where: { stationId_date: key }, create: key, update: { handPlanned: false }, select: { id: true } });
    const shifts = await tx.shift.findMany({
      where: { layer: "DRAFT", rosterDayId: null, segments: { some: { start: { gte: start, lt: end } } } },
      select: { id: true, segments: { select: { start: true }, orderBy: { start: "asc" }, take: 1 } },
    });
    // A shift belongs to the day its first segment starts on.
    const own = shifts.filter((shift) => toLocalDate(shift.segments[0].start) === day).map((shift) => shift.id);
    await tx.shift.updateMany({ where: { id: { in: own } }, data: { rosterDayId: id, planDayId: null } });
  }
}

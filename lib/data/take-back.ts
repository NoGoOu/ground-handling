import type { Prisma } from "@/generated/prisma/client";
import { giveBackDays } from "@/lib/data/hand-planned";
import { daysOf } from "@/lib/data/planning";
import { lockRoster } from "@/lib/data/publications";
import { dayValue } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { isPublished } from "@/lib/roster";
import { periodWithout, takeBackPeriod, type Period } from "@/lib/rostering/schedule";
import { BUD_STATION_ID } from "@/lib/stations";
import { localDayRange, toLocalDate } from "@/lib/time";

// Taking back the publication of the days ahead, in the test only
// (docs/tervek/szerver.md, "Publikálás visszavonása a tesztben"). Who may do
// it, and in which mode, is for the caller to check.

const midnight = (day: string) => localDayRange(day).start;
/** A shift belongs to the day its first segment starts on. */
const dayOf = (shift: { segments: { start: Date }[] }) => toLocalDate(shift.segments[0].start);
const firstStart = { segments: { select: { start: true }, orderBy: { start: "asc" }, take: 1 } } as const;

/** The published days of the period, with their publications and the shifts of both layers. */
async function loadPublished(tx: Prisma.TransactionClient, { start, end }: Period) {
  const publications = await tx.publication.findMany({ where: { startDate: { lte: midnight(end) }, endDate: { gte: midnight(start) } } });
  const days = daysOf(start, end).filter((day) => isPublished(day, publications));
  const taken = new Set(days);
  const found = await tx.shift.findMany({
    where: { layer: { in: ["PUBLISHED", "ACTUAL"] }, segments: { some: { start: { gte: midnight(start), lt: localDayRange(end).end } } } },
    select: { id: true, layer: true, ...firstStart },
  });
  return { publications, days, shifts: found.filter((shift) => taken.has(dayOf(shift))) };
}

export interface TakeBack {
  days: string[];
  /** The shifts of the actual roster, those changed by hand too. */
  shifts: number;
}

const summaryOf = ({ days, shifts }: { days: string[]; shifts: { layer: string }[] }): TakeBack => ({
  days,
  shifts: shifts.filter((shift) => shift.layer === "ACTUAL").length,
});

/** What taking back the month would take; no days when nothing of it is published from tomorrow on. */
export async function takeBackPreview(month: string, now: Date): Promise<TakeBack> {
  const period = takeBackPeriod(month, toLocalDate(now));
  return period ? summaryOf(await loadPublished(prisma, period)) : { days: [], shifts: 0 };
}

/**
 * Takes back what is published of the month from tomorrow on: the published and
 * the actual shifts of those days go, the publications keep their other days,
 * and the days are the roster maker's again. The monthly run leaves the month
 * alone from then on.
 */
export async function takeBackMonth(month: string, now: Date): Promise<TakeBack> {
  const period = takeBackPeriod(month, toLocalDate(now));
  if (!period) return { days: [], shifts: 0 };
  return prisma.$transaction(
    async (tx) => {
      await lockRoster(tx);
      const loaded = await loadPublished(tx, period);
      if (loaded.days.length === 0) return summaryOf(loaded);
      await tx.shift.deleteMany({ where: { id: { in: loaded.shifts.map((shift) => shift.id) } } });

      for (const publication of loaded.publications) {
        const own = { start: toLocalDate(publication.startDate), end: toLocalDate(publication.endDate) };
        const [kept, later] = periodWithout(own, period);
        if (!kept) {
          await tx.publication.delete({ where: { id: publication.id } });
          continue;
        }
        await tx.publication.update({ where: { id: publication.id }, data: { startDate: midnight(kept.start), endDate: midnight(kept.end) } });
        if (!later) continue;
        // Days on both sides: the later ones get a publication of their own, as it was made.
        const { publishedById, publishedAt, stationId } = publication;
        const { id } = await tx.publication.create({ data: { startDate: midnight(later.start), endDate: midnight(later.end), publishedById, publishedAt, stationId } });
        const shifts = await tx.shift.findMany({ where: { publicationId: publication.id, segments: { some: {} } }, select: { id: true, ...firstStart } });
        await tx.shift.updateMany({ where: { id: { in: shifts.filter((shift) => dayOf(shift) >= later.start).map((shift) => shift.id) } }, data: { publicationId: id } });
      }

      const station = { stationId: BUD_STATION_ID };
      const ownDays = { ...station, date: { in: loaded.days.map(dayValue) } };
      await giveBackDays(tx, loaded.days);
      await tx.rosterSlot.deleteMany({ where: { day: ownDays } });
      await tx.rosterDay.updateMany({ where: ownDays, data: { calculatedAt: null, sourceDate: null } });
      const key = { ...station, month: dayValue(`${month}-01`) };
      await tx.rosterMonth.upsert({ where: { stationId_month: key }, create: { ...key, publishedAt: now }, update: { publishedAt: now } });
      return summaryOf(loaded);
    },
    { timeout: 120_000, maxWait: 30_000 },
  );
}

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { addDays, localDayRange, toLocalDate } from "@/lib/time";

export { isPublished } from "@/lib/roster";

// A publication covers whole Budapest days, stored as the UTC instant of local
// midnight (docs/spec/beosztas.md, "Beosztás rétegei"). A day may be published only once.

export interface PublishedPeriod {
  id: string;
  startDate: Date;
  endDate: Date;
  publishedAt: Date;
  publishedBy: { name: string };
}

/** Publications that touch the given Budapest day range (both ends included). */
export async function listPublicationsInRange(
  startLocalDate: string,
  endLocalDate: string,
): Promise<PublishedPeriod[]> {
  const rows = await prisma.publication.findMany({
    where: {
      startDate: { lte: localDayRange(endLocalDate).start },
      endDate: { gte: localDayRange(startLocalDate).start },
    },
    select: { id: true, startDate: true, endDate: true, publishedAt: true, publishedBy: { select: { name: true } } },
    orderBy: { startDate: "asc" },
  });
  // Without a person it was the monthly run (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése").
  return rows.map((row) => ({ ...row, publishedBy: row.publishedBy ?? { name: messages.rosterMaker.system } }));
}

/** One writer of the draft and the published layer at a time: the roster maker and the publication. */
export async function lockRoster(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ground-handling-roster'))`;
}

export type PublishResult = { ok: true; shifts: number } | { ok: false; clash: { start: string; end: string } };

/**
 * Publishing a period (docs/spec/beosztas.md, "Beosztás rétegei"): the drafts
 * of those days become published and locked, and the actual layer is created as
 * their copy. A day may be published only once. Without a person it is the
 * monthly run.
 */
export async function publishRange(start: string, end: string, publishedById: string | null): Promise<PublishResult> {
  const startDate = localDayRange(start).start;
  const endDate = localDayRange(end).start;
  return prisma.$transaction(
    async (tx): Promise<PublishResult> => {
      await lockRoster(tx);
      const clash = await tx.publication.findFirst({
        where: { startDate: { lte: endDate }, endDate: { gte: startDate } },
        select: { startDate: true, endDate: true },
      });
      if (clash) return { ok: false, clash: { start: toLocalDate(clash.startDate), end: toLocalDate(clash.endDate) } };

      // A shift belongs to the day its first segment starts on.
      const drafts = await tx.shift.findMany({
        where: {
          layer: "DRAFT",
          segments: { some: { start: { gte: localDayRange(addDays(start, -1)).start, lt: localDayRange(end).end } } },
        },
        include: { segments: { include: { trainings: true } } },
      });
      const inPeriod = drafts.filter((shift) => {
        const first = shift.segments.reduce<Date | null>((min, s) => (!min || s.start < min ? s.start : min), null);
        if (!first) return false;
        const day = toLocalDate(first);
        return day >= start && day <= end;
      });

      const publication = await tx.publication.create({ data: { startDate, endDate, publishedById } });
      await tx.shift.updateMany({
        where: { id: { in: inPeriod.map((shift) => shift.id) } },
        data: { layer: "PUBLISHED", publicationId: publication.id },
      });
      for (const shift of inPeriod) {
        await tx.shift.create({
          data: {
            userId: shift.userId,
            layer: "ACTUAL",
            note: shift.note,
            segments: {
              create: shift.segments.map((segment) => ({
                start: segment.start,
                end: segment.end,
                segmentTypeId: segment.segmentTypeId,
                location: segment.location,
                description: segment.description,
                createBlock: segment.createBlock,
                travelBeforeMinutes: segment.travelBeforeMinutes,
                travelAfterMinutes: segment.travelAfterMinutes,
                trainings: { create: segment.trainings.map(({ trainingId }) => ({ trainingId })) },
              })),
            },
          },
        });
      }
      return { ok: true, shifts: inPeriod.length };
    },
    // A whole month is over a thousand shifts.
    { timeout: 120_000, maxWait: 30_000 },
  );
}

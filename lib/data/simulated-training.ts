import type { Prisma } from "@/generated/prisma/client";
import { defaultImportUser } from "@/lib/data/ikarus";
import { reevaluateAgentFlights } from "@/lib/data/task-rules";
import { dayText, dayValue } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { defaultValidUntil } from "@/lib/qualifications";
import { toLocalDate } from "@/lib/time";

// The simulation in the name of the invented staff (docs/tervek/pi-teszt.md,
// "2. Kitalált személyzet"): after a TRN day a passed training record is made,
// so the qualification is renewed. With real people the coordinator records it.

/** Makes the records of the trainings that are over; returns how many. Running it again makes none twice. */
export async function recordSimulatedTrainings(now: Date): Promise<number> {
  const links = await prisma.shiftSegmentTraining.findMany({
    where: { segment: { end: { lte: now }, shift: { layer: "ACTUAL", user: { invented: true, active: true } } } },
    select: {
      segment: { select: { start: true, shift: { select: { userId: true } } } },
      training: { select: { id: true, hasExam: true, passPercent: true, qualification: { select: { validityMonths: true } } } },
    },
  });
  if (links.length === 0) return 0;
  const days = links.map((link) => toLocalDate(link.segment.start));
  const records = await prisma.trainingRecord.findMany({
    where: {
      userId: { in: [...new Set(links.map((link) => link.segment.shift.userId))] },
      completedOn: { gte: dayValue(days.reduce((min, day) => (day < min ? day : min))) },
    },
    select: { userId: true, trainingId: true, completedOn: true },
  });
  const keyOf = (userId: string, trainingId: string, day: string) => `${userId} ${trainingId} ${day}`;
  // Whatever the coordinator recorded for the day, passed or not, stays the only one.
  const known = new Set(records.map((r) => keyOf(r.userId, r.trainingId, dayText(r.completedOn))));
  const missing = links
    .map((link, i) => ({ userId: link.segment.shift.userId, training: link.training, day: days[i] }))
    .filter(({ userId, training, day }) => !known.has(keyOf(userId, training.id, day)));
  if (missing.length === 0) return 0;
  const admin = await defaultImportUser(null);
  if (!admin) return 0;

  const data = missing.map(({ userId, training, day }): Prisma.TrainingRecordCreateManyInput => {
    const validUntil = training.qualification && defaultValidUntil(day, training.qualification.validityMonths);
    return {
      userId,
      trainingId: training.id,
      completedOn: dayValue(day),
      examPercent: training.hasExam ? (training.passPercent ?? 0) : null,
      passed: true,
      validUntil: validUntil ? dayValue(validUntil) : null,
      note: messages.inventedStaff.generated.trainingNote,
      createdById: admin.id,
    };
  });
  await prisma.trainingRecord.createMany({ data });
  for (const userId of new Set(missing.map((m) => m.userId))) await reevaluateAgentFlights(userId);
  return data.length;
}

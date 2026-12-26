import { Prisma } from "@/generated/prisma/client";
import { toSegmentDef } from "@/lib/timeline/segments";
import { toSource } from "@/lib/timeline/source";

// The database side of the task rules (docs/tervek/feladat-szabalyok.md).

type Tx = Prisma.TransactionClient;

/**
 * Writes an airline's task types and templates as rules, times and milestone
 * sets, under the same ids: the migration did the same to the airlines there
 * were ("Lépésterv" 1). Called after every change of them, until the rules have
 * an admin page of their own ("Lépésterv" 5).
 */
export async function syncAirlineRules(tx: Tx, airlineId: string): Promise<void> {
  const airline = await tx.airline.findUniqueOrThrow({
    where: { id: airlineId },
    select: {
      iataCode: true,
      templates: { include: { milestones: { orderBy: { order: "asc" } }, segments: { orderBy: [{ case: "asc" }, { order: "asc" }] } } },
      taskTypes: {
        include: { taskType: { select: { name: true } }, requirements: { select: { part: true, qualificationId: true } } },
        orderBy: [{ isPrimary: "desc" }, { taskType: { code: "asc" } }],
      },
    },
  });
  const { iataCode, templates, taskTypes } = airline;

  for (const template of templates) {
    const items = template.milestones.map(({ order, code, name, anchor, offsetMinutes, required, part }) => ({ order, code, name, anchor, offsetMinutes, required, part }));
    const name = `${iataCode} ${template.name}`;
    await tx.milestoneSet.upsert({
      where: { id: template.id },
      create: { id: template.id, name, items: { create: items } },
      update: { name, items: { deleteMany: {}, create: items } },
    });
  }

  const ids = taskTypes.map((type) => type.id);
  await tx.taskRule.deleteMany({ where: { id: { notIn: ids }, allAirlines: false, airlines: { some: { airlineId } } } });
  await tx.airlineTime.deleteMany({ where: { id: { notIn: ids }, airlineId } });

  let order = (await tx.taskRule.aggregate({ _max: { order: true } }))._max.order ?? 0;
  for (const type of taskTypes) {
    const template = templates.find((t) => t.id === type.templateId)!;
    const params = {
      milestoneSetId: template.id,
      minTurnaroundMinutes: template.minTurnaroundMinutes,
      beforeArrivalMinutes: template.beforeArrivalMinutes,
      afterArrivalMinutes: template.afterArrivalMinutes,
      beforeDepartureMinutes: template.beforeDepartureMinutes,
      afterDepartureMinutes: template.afterDepartureMinutes,
      minBreakMinutes: template.minBreakMinutes,
    };
    const rule = {
      name: `${iataCode} – ${type.taskType.name}`,
      active: type.active,
      taskTypeId: type.taskTypeId,
      isPrimary: type.isPrimary,
      arrivalPart: template.arrivalPart,
      departurePart: template.departurePart,
      ...params,
    };
    const time = {
      ...params,
      segments: template.segments.length > 0 ? (toSource(template.segments.map(toSegmentDef), template.milestones) as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    };
    await tx.taskRule.upsert({
      where: { id: type.id },
      create: { id: type.id, order: (order += 10), ...rule, airlines: { create: { airlineId } }, requirements: { create: type.requirements } },
      update: { ...rule, requirements: { deleteMany: {}, create: type.requirements } },
    });
    await tx.airlineTime.upsert({
      where: { id: type.id },
      create: { id: type.id, airlineId, taskTypeId: type.taskTypeId, ...time, requirements: { create: type.requirements } },
      update: { ...time, requirements: { deleteMany: {}, create: type.requirements } },
    });
  }
}

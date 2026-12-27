import { prisma } from "@/lib/db";

// Task types (docs/spec/jaratok.md, "Feladattípusok"). Everything made before
// them belongs to the "Alap" task type; the migration creates it, and so does
// the seed.

export const BASE_TASK_TYPE = { name: "Alap", code: "ALAP" } as const;

/**
 * The base task type of the tasks not tied to a flight
 * (docs/tervek/adhoc-feladatok.md, "Az ad hoc feladat"). It may be renamed, so
 * its fixed id tells it; the migration and the seed make it. The rules of the
 * flights do not offer it.
 */
export const AD_HOC_TASK_TYPE = { id: "task-type-ad-hoc", name: "AD HOC", code: "ADHOC" } as const;

/** The airlines a flight may be made for: those we handle (docs/spec/feladat-szabalyok.md, "Adatok"). */
export async function listAirlineOptions() {
  const airlines = await prisma.airline.findMany({
    where: { handling: { not: "NO" } },
    select: { id: true, name: true, iataCode: true },
    orderBy: { name: "asc" },
  });
  return airlines.map((airline) => ({ id: airline.id, label: `${airline.name} (${airline.iataCode})` }));
}

/** The task types an ad hoc task may have: every one, its own first. */
export async function listTaskTypes() {
  const taskTypes = await prisma.taskType.findMany({ select: { id: true, name: true, code: true }, orderBy: { code: "asc" } });
  const own = (type: { id: string }) => Number(type.id === AD_HOC_TASK_TYPE.id);
  return taskTypes.sort((a, b) => own(b) - own(a));
}

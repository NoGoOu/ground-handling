import { prisma } from "@/lib/db";

// Task types (docs/spec/jaratok.md, "Feladattípusok"). Everything made before
// them belongs to the "Alap" task type; the migration creates it, and so does
// the seed.

export const BASE_TASK_TYPE = { name: "Alap", code: "ALAP" } as const;

/** The airlines a flight may be made for: those we handle (docs/tervek/feladat-szabalyok.md, "Adatok"). */
export async function listAirlineOptions() {
  const airlines = await prisma.airline.findMany({
    where: { handling: { not: "NO" } },
    select: { id: true, name: true, iataCode: true },
    orderBy: { name: "asc" },
  });
  return airlines.map((airline) => ({ id: airline.id, label: `${airline.name} (${airline.iataCode})` }));
}

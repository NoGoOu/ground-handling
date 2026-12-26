import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  isCargo,
  taskValues,
  type AirlineTimeDef,
  type PartRequirements,
  type TaskRuleDef,
  type TaskValues,
} from "@/lib/task-rules/evaluate";
import { readSourceSegments } from "@/lib/timeline/source";
import type { MilestoneDef, Part, TemplateParams } from "@/lib/turnaround";

// The rules, the airlines' times and the tables they look at, as the pure
// evaluation takes them (docs/tervek/feladat-szabalyok.md, "Adatok").

export type Db = Prisma.TransactionClient;

/** What tells whether a flight is a cargo one. */
export interface CargoFacts {
  airlineId: string;
  aircraftType: string | null;
}

export interface RuleBook {
  rules: TaskRuleDef[];
  times: AirlineTimeDef[];
  /** The milestones of each set. */
  sets: Map<string, { name: string; milestones: Omit<MilestoneDef, "id">[] }>;
  isCargo(flight: CargoFacts): boolean;
  /** Undefined when the stand is not set or not known. */
  bridgeOf(stand: string | null): boolean | undefined;
  /** What a rule gives a flight now; null when the rule is gone. */
  valuesOf(ruleId: string | null, flight: CargoFacts): TaskValues | null;
}

const requirementsOf = (rows: readonly { part: Part; qualificationId: string }[]): PartRequirements => ({
  ARRIVAL_PART: rows.filter((r) => r.part === "ARRIVAL_PART").map((r) => r.qualificationId),
  DEPARTURE_PART: rows.filter((r) => r.part === "DEPARTURE_PART").map((r) => r.qualificationId),
});

function paramsOf<T extends TemplateParams | { [K in keyof TemplateParams]: number | null }>(row: T) {
  const { minTurnaroundMinutes, beforeArrivalMinutes, afterArrivalMinutes, beforeDepartureMinutes, afterDepartureMinutes, minBreakMinutes } = row;
  return { minTurnaroundMinutes, beforeArrivalMinutes, afterArrivalMinutes, beforeDepartureMinutes, afterDepartureMinutes, minBreakMinutes };
}

/** Stands are typed by hand on the flight: spaces and case do not count. */
export const standCode = (stand: string) => stand.replace(/\s+/g, "").toUpperCase();

export async function loadRuleBook(db: Db = prisma): Promise<RuleBook> {
  const rows = await db.taskRule.findMany({ include: { airlines: true, requirements: true }, orderBy: [{ order: "asc" }, { id: "asc" }] });
  const timeRows = await db.airlineTime.findMany({ include: { requirements: true } });
  const setRows = await db.milestoneSet.findMany({ include: { items: { orderBy: { order: "asc" } } } });
  const stands = await db.stand.findMany({ select: { code: true, bridge: true } });
  const characters = new Map((await db.airline.findMany({ select: { id: true, character: true } })).map((a) => [a.id, a.character]));
  const cargoTypes = new Set((await db.aircraftType.findMany({ where: { cargo: true }, select: { code: true } })).map((t) => t.code.toUpperCase()));

  const rules = rows.map((row): TaskRuleDef => ({
    id: row.id,
    order: row.order,
    active: row.active,
    allAirlines: row.allAirlines,
    airlineIds: row.airlines.filter((a) => !a.excluded).map((a) => a.airlineId),
    excludedAirlineIds: row.airlines.filter((a) => a.excluded).map((a) => a.airlineId),
    character: row.character,
    stand: row.stand,
    missingQualificationId: row.missingQualificationId,
    taskTypeId: row.taskTypeId,
    count: row.count,
    isPrimary: row.isPrimary,
    parts: { arrival: row.arrivalPart, departure: row.departurePart },
    milestoneSetId: row.milestoneSetId,
    params: paramsOf(row) as TemplateParams,
    requirements: requirementsOf(row.requirements),
  }));
  const times = timeRows.map((row): AirlineTimeDef => ({
    airlineId: row.airlineId,
    character: row.character,
    taskTypeId: row.taskTypeId,
    milestoneSetId: row.milestoneSetId,
    params: paramsOf(row),
    segments: readSourceSegments(row.segments),
    requirements: requirementsOf(row.requirements),
  }));
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const bridges = new Map(stands.map((s) => [standCode(s.code), s.bridge ?? undefined]));
  const cargo = (flight: CargoFacts) => isCargo(characters.get(flight.airlineId) ?? "PAX", flight.aircraftType, cargoTypes);
  return {
    rules,
    times,
    sets: new Map(setRows.map((set) => [set.id, { name: set.name, milestones: set.items.map(({ order, code, name, anchor, offsetMinutes, required, part }) => ({ order, code, name, anchor, offsetMinutes, required, part })) }])),
    isCargo: cargo,
    bridgeOf: (stand) => (stand ? bridges.get(standCode(stand)) : undefined),
    valuesOf: (ruleId, flight) => {
      const rule = ruleId ? byId.get(ruleId) : undefined;
      return rule ? taskValues(rule, flight.airlineId, cargo(flight), times) : null;
    },
  };
}

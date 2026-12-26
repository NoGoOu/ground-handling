import type { SourceSegment } from "@/lib/timeline/source";
import type { Part, TemplateParams, TemplateParts } from "@/lib/turnaround";

// Which tasks a flight needs, and with what values
// (docs/tervek/feladat-szabalyok.md, "Kiértékelés"). Pure.

export type Handling = "YES" | "NO" | "PAX_ONLY" | "CARGO_ONLY";
export type AirlineCharacter = "PAX" | "CARGO" | "MIXED";
export type FlightCharacter = "ANY" | "PAX" | "CARGO";
export type StandCondition = "ANY" | "BRIDGE" | "NO_BRIDGE";
export type HandledParts = "BOTH" | "ARRIVAL" | "DEPARTURE";

/** The qualifications each part needs. */
export type PartRequirements = Record<Part, readonly string[]>;

export interface TaskRuleDef {
  id: string;
  order: number;
  active: boolean;
  allAirlines: boolean;
  /** The airlines it is for, unless it is for all. */
  airlineIds: readonly string[];
  excludedAirlineIds: readonly string[];
  character: FlightCharacter;
  stand: StandCondition;
  /** Only when the primary task's agent has no valid qualification of this kind. */
  missingQualificationId: string | null;
  taskTypeId: string;
  count: number;
  isPrimary: boolean;
  parts: TemplateParts;
  milestoneSetId: string;
  params: TemplateParams;
  requirements: PartRequirements;
}

/** An airline's own times for a task type; null leaves the rule's value. */
export interface AirlineTimeDef {
  airlineId: string;
  character: FlightCharacter;
  taskTypeId: string;
  milestoneSetId: string | null;
  params: { [K in keyof TemplateParams]: number | null };
  segments: SourceSegment[] | null;
  /** A part with none here keeps the rule's. */
  requirements: PartRequirements;
}

export interface FlightFacts {
  airlineId: string;
  cargo: boolean;
  /** Undefined when the stand is not set or not known. */
  bridge: boolean | undefined;
  /** The parts the flight has; a cancelled one is still there. */
  parts: TemplateParts;
  handled: HandledParts;
}

export interface NeededTask {
  taskTypeId: string;
  /** 1, 2… when the flight needs several of the type. */
  number: number;
  isPrimary: boolean;
  rule: TaskRuleDef;
}

export interface Evaluation {
  tasks: NeededTask[];
  /** No rule gave a primary task: the first one is it, with a warning. */
  primaryFallback: boolean;
}

/**
 * Whether it is a cargo flight; on a mixed airline the aircraft type decides,
 * and a flight with an unknown type counts as a passenger one.
 */
export function isCargo(character: AirlineCharacter, aircraftType: string | null, cargoTypes: ReadonlySet<string>): boolean {
  if (character !== "MIXED") return character === "CARGO";
  return !!aircraftType && cargoTypes.has(aircraftType.toUpperCase());
}

/** Whether a flight of the airline is ours: the imports leave the others out. */
export function isHandled(handling: Handling, cargo: boolean): boolean {
  if (handling === "PAX_ONLY") return !cargo;
  if (handling === "CARGO_ONLY") return cargo;
  return handling === "YES";
}

export function partsOf(handled: HandledParts): TemplateParts {
  return { arrival: handled !== "DEPARTURE", departure: handled !== "ARRIVAL" };
}

export function commonParts(a: TemplateParts, b: TemplateParts): TemplateParts {
  return { arrival: a.arrival && b.arrival, departure: a.departure && b.departure };
}

const some = (parts: TemplateParts) => parts.arrival || parts.departure;

const characterMatches = (wanted: FlightCharacter, cargo: boolean) => wanted === "ANY" || (wanted === "CARGO") === cargo;

/** Whether the rule's list of airlines has this one. */
export function isFor(rule: Pick<TaskRuleDef, "allAirlines" | "airlineIds" | "excludedAirlineIds">, airlineId: string): boolean {
  return rule.allAirlines ? !rule.excludedAirlineIds.includes(airlineId) : rule.airlineIds.includes(airlineId);
}

function matches(rule: TaskRuleDef, flight: FlightFacts, lacks: (qualificationId: string) => boolean): boolean {
  if (!rule.active) return false;
  if (!isFor(rule, flight.airlineId)) return false;
  if (!characterMatches(rule.character, flight.cargo)) return false;
  // An unknown stand counts as one with a bridge: rather a task too many.
  if (rule.stand !== "ANY" && (rule.stand === "BRIDGE") !== (flight.bridge ?? true)) return false;
  return !rule.missingQualificationId || lacks(rule.missingQualificationId);
}

/**
 * The tasks of a flight. A task type is needed when any active rule of it
 * matches; the first one, from the top, gives the count and the values.
 * `lacks` tells what the primary task's agent has no valid qualification for;
 * without an agent the rules that ask for it do not match.
 */
export function evaluateFlight(
  flight: FlightFacts,
  rules: readonly TaskRuleDef[],
  lacks: (qualificationId: string) => boolean = () => false,
): Evaluation {
  const handled = partsOf(flight.handled);
  // A part that is not handled gets no task. A rule for a part the flight does
  // not have still gives one, with nothing to do on it (docs/spec/jaratok.md,
  // "Feladattípusok").
  if (!some(commonParts(handled, flight.parts))) return { tasks: [], primaryFallback: false };

  const first = new Map<string, TaskRuleDef>();
  for (const rule of [...rules].sort((a, b) => a.order - b.order)) {
    if (!first.has(rule.taskTypeId) && matches(rule, flight, lacks)) first.set(rule.taskTypeId, rule);
  }
  const needed = [...first.values()].filter((rule) => some(commonParts(rule.parts, handled)));
  const primary = needed.find((rule) => rule.isPrimary) ?? needed[0];
  return {
    tasks: needed.flatMap((rule) =>
      Array.from({ length: rule.count }, (_, i) => ({ taskTypeId: rule.taskTypeId, number: i + 1, isPrimary: rule === primary && i === 0, rule })),
    ),
    primaryFallback: needed.length > 0 && !primary.isPrimary,
  };
}

/** What a task is made with: the template's content, and the qualifications it needs. */
export interface TaskValues {
  parts: TemplateParts;
  milestoneSetId: string;
  params: TemplateParams;
  segments: SourceSegment[];
  requirements: PartRequirements;
}

/**
 * The rule's values with the airline's own times over them; those for passenger
 * or cargo flights are stronger than those for any.
 */
export function taskValues(rule: TaskRuleDef, airlineId: string, cargo: boolean, times: readonly AirlineTimeDef[]): TaskValues {
  const own = times
    .filter((t) => t.airlineId === airlineId && t.taskTypeId === rule.taskTypeId && characterMatches(t.character, cargo))
    .sort((a, b) => Number(a.character === "ANY") - Number(b.character === "ANY"));
  const pick = <T>(value: (time: AirlineTimeDef) => T | null, fallback: T): T => {
    for (const time of own) {
      const found = value(time);
      if (found !== null) return found;
    }
    return fallback;
  };
  const required = (part: Part) => pick((t) => (t.requirements[part].length > 0 ? t.requirements[part] : null), rule.requirements[part]);
  return {
    parts: rule.parts,
    milestoneSetId: pick((t) => t.milestoneSetId, rule.milestoneSetId),
    params: Object.fromEntries((Object.keys(rule.params) as (keyof TemplateParams)[]).map((key) => [key, pick((t) => t.params[key], rule.params[key])])) as unknown as TemplateParams,
    segments: pick((t) => t.segments, []),
    requirements: { ARRIVAL_PART: required("ARRIVAL_PART"), DEPARTURE_PART: required("DEPARTURE_PART") },
  };
}

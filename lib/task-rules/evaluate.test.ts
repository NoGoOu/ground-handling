import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS } from "@/lib/demo-template";
import { BOTH_PARTS } from "@/lib/turnaround";
import {
  evaluateFlight,
  isCargo,
  isHandled,
  taskValues,
  type AirlineTimeDef,
  type FlightFacts,
  type TaskRuleDef,
} from "./evaluate";

// The examples the owner gave, as rules: RAMP is the ramp agent's task. How
// rules are evaluated: docs/spec/feladat-szabalyok.md, "Kiértékelés".

let order = 0;
const rule = (id: string, taskTypeId: string, more: Partial<TaskRuleDef> = {}): TaskRuleDef => ({
  id,
  order: (order += 10),
  active: true,
  allAirlines: true,
  airlineIds: [],
  excludedAirlineIds: [],
  character: "ANY",
  stand: "ANY",
  missingQualificationId: null,
  taskTypeId,
  count: 1,
  isPrimary: false,
  parts: BOTH_PARTS,
  milestoneSetId: "set",
  params: DEFAULT_TEMPLATE_PARAMS,
  requirements: { ARRIVAL_PART: [], DEPARTURE_PART: [] },
  ...more,
});
const only = (...airlineIds: string[]) => ({ allAirlines: false, airlineIds });

const RULES = [
  rule("fedex", "RAMP", { ...only("FX"), character: "CARGO", isPrimary: true, requirements: { ARRIVAL_PART: ["HDS"], DEPARTURE_PART: ["HDS"] } }),
  rule("ups", "HDS", { ...only("5X"), character: "CARGO", isPrimary: true }),
  rule("cargo", "RAMP", { character: "CARGO", count: 2, isPrimary: true, excludedAirlineIds: ["5X"] }),
  rule("pax", "RAMP", { character: "PAX", isPrimary: true }),
  rule("hds", "HDS", { character: "PAX", stand: "BRIDGE", excludedAirlineIds: ["FR", "EW"] }),
  rule("hds-missing", "HDS", { character: "PAX", missingQualificationId: "HDS" }),
];

const flight = (airlineId: string, more: Partial<FlightFacts> = {}): FlightFacts => ({
  airlineId,
  cargo: false,
  bridge: true,
  parts: BOTH_PARTS,
  handled: "BOTH",
  ...more,
});
/** "RAMP1*" is the primary task. */
const tasksOf = (facts: FlightFacts, { rules = RULES, lacks = [] as string[] } = {}) =>
  evaluateFlight(facts, rules, (id) => lacks.includes(id)).tasks.map((t) => `${t.taskTypeId}${t.number}${t.isPrimary ? "*" : ""}`);

describe("the owner's examples", () => {
  it("give a passenger flight HDS on a stand with a bridge, but not to Ryanair and Eurowings", () => {
    expect(tasksOf(flight("LH"))).toEqual(["RAMP1*", "HDS1"]);
    expect(tasksOf(flight("FR"))).toEqual(["RAMP1*"]);
    expect(tasksOf(flight("EW"))).toEqual(["RAMP1*"]);
  });

  it("give none without a bridge; an unknown stand counts as one with a bridge", () => {
    expect(tasksOf(flight("LH", { bridge: false }))).toEqual(["RAMP1*"]);
    expect(tasksOf(flight("LH", { bridge: undefined }))).toEqual(["RAMP1*", "HDS1"]);
  });

  it("give HDS where it is not needed otherwise when the agent has no HDS", () => {
    expect(tasksOf(flight("FR"), { lacks: ["HDS"] })).toEqual(["RAMP1*", "HDS1"]);
    expect(tasksOf(flight("LH", { bridge: false }), { lacks: ["HDS"] })).toEqual(["RAMP1*", "HDS1"]);
    expect(tasksOf(flight("FR"), { lacks: ["OTHER"] })).toEqual(["RAMP1*"]);
  });

  it("give a cargo flight two ramp agents and no HDS", () => {
    expect(tasksOf(flight("CV", { cargo: true }), { lacks: ["HDS"] })).toEqual(["RAMP1*", "RAMP2"]);
  });

  it("give UPS only an HDS task, and FedEx one ramp agent, who needs HDS", () => {
    expect(tasksOf(flight("5X", { cargo: true }))).toEqual(["HDS1*"]);
    const [fedex, ...rest] = evaluateFlight(flight("FX", { cargo: true }), RULES).tasks;
    expect(rest).toEqual([]);
    expect(fedex).toMatchObject({ taskTypeId: "RAMP", isPrimary: true, rule: { id: "fedex" } });
    expect(taskValues(fedex.rule, "FX", true, []).requirements.ARRIVAL_PART).toEqual(["HDS"]);
  });
});

describe("the character and the handling of an airline", () => {
  const cargoTypes = new Set(["74Y"]);

  it("come from the aircraft type on a mixed airline only", () => {
    expect(isCargo("MIXED", "74Y", cargoTypes)).toBe(true);
    expect(isCargo("MIXED", "74y", cargoTypes)).toBe(true);
    expect(isCargo("MIXED", "77W", cargoTypes)).toBe(false);
    expect(isCargo("MIXED", null, cargoTypes)).toBe(false);
    expect(isCargo("PAX", "74Y", cargoTypes)).toBe(false);
    expect(isCargo("CARGO", null, cargoTypes)).toBe(true);
  });

  it("decide whether a flight is ours", () => {
    expect([isHandled("YES", false), isHandled("YES", true)]).toEqual([true, true]);
    expect([isHandled("NO", false), isHandled("NO", true)]).toEqual([false, false]);
    expect([isHandled("PAX_ONLY", false), isHandled("PAX_ONLY", true)]).toEqual([true, false]);
    expect([isHandled("CARGO_ONLY", false), isHandled("CARGO_ONLY", true)]).toEqual([false, true]);
  });
});

describe("the rules", () => {
  it("count from the top: the first that matches gives the values", () => {
    const rules = [rule("b", "RAMP", { order: 2, count: 3, isPrimary: true }), rule("a", "RAMP", { ...only("LH"), order: 1, isPrimary: true })];
    expect(evaluateFlight(flight("LH"), rules).tasks.map((t) => t.rule.id)).toEqual(["a"]);
    expect(tasksOf(flight("BA"), { rules })).toEqual(["RAMP1*", "RAMP2", "RAMP3"]);
  });

  it("do not count when inactive", () => {
    expect(tasksOf(flight("LH"), { rules: [rule("off", "RAMP", { active: false })] })).toEqual([]);
  });

  it("give exactly one primary task: the first primary row, or the first task with a warning", () => {
    const two = [rule("a", "RAMP"), rule("b", "HDS", { isPrimary: true }), rule("c", "GOU", { isPrimary: true })];
    expect(tasksOf(flight("LH"), { rules: two })).toEqual(["RAMP1", "HDS1*", "GOU1"]);
    expect(evaluateFlight(flight("LH"), two).primaryFallback).toBe(false);
    const none = [rule("a", "RAMP", { count: 2 }), rule("b", "HDS")];
    expect(tasksOf(flight("LH"), { rules: none })).toEqual(["RAMP1*", "RAMP2", "HDS1"]);
    expect(evaluateFlight(flight("LH"), none).primaryFallback).toBe(true);
  });
});

describe("the handled parts", () => {
  const rules = [rule("both", "RAMP", { isPrimary: true }), rule("dep", "HDS", { parts: { arrival: false, departure: true } })];
  const arrivalOnly = { arrival: true, departure: false };

  it("leave out the tasks of a part that is not handled", () => {
    expect(tasksOf(flight("LH", { handled: "ARRIVAL" }), { rules })).toEqual(["RAMP1*"]);
    expect(tasksOf(flight("LH", { handled: "DEPARTURE" }), { rules })).toEqual(["RAMP1*", "HDS1"]);
  });

  it("give no task when the flight has only the other part", () => {
    expect(tasksOf(flight("LH", { handled: "DEPARTURE", parts: arrivalOnly }), { rules })).toEqual([]);
  });

  it("do not take away a task with nothing to do on the flight, as before", () => {
    expect(tasksOf(flight("LH", { parts: arrivalOnly }), { rules })).toEqual(["RAMP1*", "HDS1"]);
  });
});

describe("the values of a task", () => {
  const none = { minTurnaroundMinutes: null, beforeArrivalMinutes: null, afterArrivalMinutes: null, beforeDepartureMinutes: null, afterDepartureMinutes: null, minBreakMinutes: null };
  const time = (more: Partial<AirlineTimeDef>): AirlineTimeDef => ({
    airlineId: "LH",
    character: "ANY",
    taskTypeId: "RAMP",
    milestoneSetId: null,
    params: none,
    segments: null,
    requirements: { ARRIVAL_PART: [], DEPARTURE_PART: [] },
    ...more,
  });
  const base = rule("r", "RAMP", { requirements: { ARRIVAL_PART: ["A"], DEPARTURE_PART: ["B"] } });

  it("are the rule's, where the airline has none of its own", () => {
    const other = [time({ airlineId: "BA", milestoneSetId: "ba" }), time({ taskTypeId: "HDS", milestoneSetId: "hds" })];
    expect(taskValues(base, "LH", false, other)).toEqual({
      parts: BOTH_PARTS,
      milestoneSetId: "set",
      params: DEFAULT_TEMPLATE_PARAMS,
      segments: [],
      requirements: { ARRIVAL_PART: ["A"], DEPARTURE_PART: ["B"] },
    });
  });

  it("take the airline's value one by one, passenger or cargo before any", () => {
    const times = [
      time({ milestoneSetId: "own", params: { ...none, beforeArrivalMinutes: 0, afterArrivalMinutes: 30 }, requirements: { ARRIVAL_PART: ["X"], DEPARTURE_PART: [] } }),
      time({ character: "CARGO", params: { ...none, afterArrivalMinutes: 90 }, requirements: { ARRIVAL_PART: [], DEPARTURE_PART: ["Y", "Z"] } }),
    ];
    const cargo = taskValues(base, "LH", true, times);
    expect(cargo.milestoneSetId).toBe("own");
    expect(cargo.params).toEqual({ ...DEFAULT_TEMPLATE_PARAMS, beforeArrivalMinutes: 0, afterArrivalMinutes: 90 });
    expect(cargo.requirements).toEqual({ ARRIVAL_PART: ["X"], DEPARTURE_PART: ["Y", "Z"] });
    const pax = taskValues(base, "LH", false, times);
    expect(pax.params.afterArrivalMinutes).toBe(30);
    expect(pax.requirements.DEPARTURE_PART).toEqual(["B"]);
  });
});

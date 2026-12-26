import { describe, expect, it } from "vitest";
import type { Evaluation, TaskRuleDef } from "./evaluate";
import { primaryOf, reconcile, type ExistingTask } from "./reconcile";

// docs/tervek/feladat-szabalyok.md, "Kiértékelés".

const rule = { id: "rule" } as TaskRuleDef;
/** "RAMP1*" is a needed primary task. */
const evaluation = (...codes: string[]): Evaluation => ({
  tasks: codes.map((code) => ({ taskTypeId: code.slice(0, 4), number: Number(code[4]), isPrimary: code.endsWith("*"), rule })),
  primaryFallback: false,
});
const task = (code: string, more: Partial<ExistingTask> = {}): ExistingTask => ({
  id: code.slice(0, 5),
  taskTypeId: code.slice(0, 4),
  number: Number(code[4]),
  isPrimary: code.endsWith("*"),
  need: "NEEDED",
  started: false,
  assigned: false,
  ...more,
});
const result = (existing: ExistingTask[], ...needed: string[]) => {
  const { create, tasks } = reconcile(existing, evaluation(...needed));
  return [
    ...tasks.map((t) => `${t.id}${t.isPrimary ? "*" : ""} ${t.need}${t.values ? "" : " kept"}`),
    ...create.map((t) => `${t.needed.taskTypeId}${t.needed.number}${t.isPrimary ? "*" : ""} new`),
  ];
};

describe("a new evaluation of a flight", () => {
  it("creates its tasks at first, and changes nothing the second time", () => {
    expect(result([], "RAMP1*", "RAMP2", "HDS_1")).toEqual(["RAMP1* new", "RAMP2 new", "HDS_1 new"]);
    expect(result([task("RAMP1*"), task("HDS_1")], "RAMP1*", "HDS_1")).toEqual(["RAMP1* NEEDED", "HDS_1 NEEDED"]);
  });

  it("hides a task no longer needed, and brings the same one back", () => {
    expect(result([task("RAMP1*"), task("HDS_1")], "RAMP1*")).toEqual(["RAMP1* NEEDED", "HDS_1 NOT_NEEDED kept"]);
    expect(result([task("RAMP1*"), task("HDS_1", { need: "NOT_NEEDED" })], "RAMP1*", "HDS_1")).toEqual(["RAMP1* NEEDED", "HDS_1 NEEDED"]);
  });

  it("keeps a recorded or assigned task, as surplus", () => {
    expect(result([task("RAMP1*"), task("HDS_1", { started: true })], "RAMP1*")).toEqual(["RAMP1* NEEDED", "HDS_1 SURPLUS kept"]);
    expect(result([task("RAMP1*"), task("HDS_1", { assigned: true })], "RAMP1*")).toEqual(["RAMP1* NEEDED", "HDS_1 SURPLUS kept"]);
    // Once nobody is on it, it goes.
    expect(result([task("RAMP1*"), task("HDS_1", { need: "SURPLUS" })], "RAMP1*")).toEqual(["RAMP1* NEEDED", "HDS_1 NOT_NEEDED kept"]);
  });

  it("gives a started task no new template, an assigned one does get it", () => {
    expect(result([task("RAMP1*", { started: true })], "RAMP1*")).toEqual(["RAMP1* NEEDED kept"]);
    expect(result([task("RAMP1*", { assigned: true })], "RAMP1*")).toEqual(["RAMP1* NEEDED"]);
  });

  it("takes the second of a type away before the first", () => {
    expect(result([task("RAMP1*"), task("RAMP2")], "RAMP1*")).toEqual(["RAMP1* NEEDED", "RAMP2 NOT_NEEDED kept"]);
  });
});

describe("the primary task", () => {
  const primaries = (lines: string[]) => lines.filter((line) => line.includes("*"));

  it("moves with the rules until it is started", () => {
    expect(primaries(result([task("RAMP1*")], "RAMP1", "HDS_1*"))).toEqual(["HDS_1* new"]);
    expect(primaries(result([task("RAMP1*", { started: true })], "RAMP1", "HDS_1*"))).toEqual(["RAMP1* NEEDED kept"]);
    expect(primaries(result([task("RAMP1*", { started: true })], "HDS_1*"))).toEqual(["RAMP1* SURPLUS kept"]);
  });

  it("is always exactly one, also when no task is needed", () => {
    expect(primaries(result([task("RAMP1*", { assigned: true }), task("HDS_1")]))).toEqual(["RAMP1* SURPLUS kept"]);
    expect(primaries(result([task("RAMP1*"), task("HDS_1", { assigned: true })]))).toEqual(["HDS_1* SURPLUS kept"]);
    expect(primaries(result([task("RAMP1*"), task("HDS_1")]))).toEqual(["RAMP1* NOT_NEEDED kept"]);
    expect(result([])).toEqual([]);
  });

  it("is found among the flight's tasks, for its agent", () => {
    const tasks = [task("RAMP1*"), task("HDS_1")];
    expect(primaryOf(tasks, evaluation("RAMP1*", "HDS_1"))?.id).toBe("RAMP1");
    expect(primaryOf(tasks, evaluation("RAMP1", "HDS_1*"))?.id).toBe("HDS_1");
    expect(primaryOf(tasks, evaluation("GOU_1*"))).toBeNull();
    expect(primaryOf([task("RAMP1*", { started: true })], evaluation("GOU_1*"))?.id).toBe("RAMP1");
  });
});

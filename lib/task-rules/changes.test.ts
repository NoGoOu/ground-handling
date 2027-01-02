import { describe, expect, it } from "vitest";
import { addChanges, countChanges, noChanges, type TaskState } from "@/lib/task-rules/changes";

// The counts of a re-evaluation (docs/tervek/szerver.md, "A mintanap").

const task = (id: string, over: Partial<TaskState> = {}): TaskState => ({ id, need: "NEEDED", isPrimary: false, ruleId: "r1", templateId: "t1", ...over });

describe("what a re-evaluation changed", () => {
  it("counts each task once, by what became of it", () => {
    const before = [task("same"), task("template"), task("primary"), task("gone"), task("kept"), task("back", { need: "NOT_NEEDED" })];
    const after = [
      task("same"),
      task("template", { ruleId: "r2", templateId: "t2" }),
      task("primary", { isPrimary: true }),
      task("gone", { need: "NOT_NEEDED", isPrimary: true }),
      task("kept", { need: "SURPLUS" }),
      task("back", { templateId: "t2" }),
      task("new"),
    ];
    expect(countChanges(before, after)).toEqual({ created: 1, changed: 2, restored: 1, notNeeded: 1, surplus: 1 });
  });

  it("is nothing when nothing changed", () => {
    expect(countChanges([task("a")], [task("a")])).toEqual(noChanges());
  });

  it("adds up over the batches", () => {
    const one = { created: 1, changed: 2, restored: 3, notNeeded: 4, surplus: 5 };
    expect(addChanges(one, one)).toEqual({ created: 2, changed: 4, restored: 6, notNeeded: 8, surplus: 10 });
    expect(addChanges(one, noChanges())).toEqual(one);
  });
});

import { describe, expect, it } from "vitest";
import { agentsOnOtherTasks } from "@/lib/task-types";

describe("the same agent on two tasks of a flight", () => {
  const task = (id: string, arrivalAgentId: string | null, departureAgentId: string | null) => ({
    id,
    arrivalAgentId,
    departureAgentId,
  });

  it("is found on either part", () => {
    const gou = task("gou", "anna", "bela");
    expect(agentsOnOtherTasks(gou, [gou, task("hds", null, "anna")])).toEqual(["anna"]);
    expect(agentsOnOtherTasks(gou, [gou, task("hds", "bela", null)])).toEqual(["bela"]);
  });

  it("is not the same agent on both parts of one task", () => {
    const gou = task("gou", "anna", "anna");
    expect(agentsOnOtherTasks(gou, [gou, task("hds", "bela", "bela")])).toEqual([]);
  });
});

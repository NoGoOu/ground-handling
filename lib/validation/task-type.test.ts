import { describe, expect, it } from "vitest";
import { messages } from "@/lib/messages";
import { fieldErrors } from "@/lib/validation/form";
import { taskTypeSchema } from "@/lib/validation/task-type";

const e = messages.taskTypes.errors;

describe("task type form", () => {
  it("takes a name and a short upper-case code", () => {
    expect(taskTypeSchema.parse({ name: " Ground ops ", code: "gou" })).toEqual({ name: "Ground ops", code: "GOU" });
  });

  it("rejects an empty name and an odd code", () => {
    const result = taskTypeSchema.safeParse({ name: "", code: "G-1" });
    expect(result.success ? {} : fieldErrors(result.error)).toEqual({ name: e.name, code: e.code });
  });
});

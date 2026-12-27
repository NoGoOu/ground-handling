import { describe, expect, it } from "vitest";
import { finish, inSteps, type Steps } from "./steps";

function* count(to: number, seen: string[]): Steps<number> {
  for (let i = 1; i <= to; i++) {
    seen.push(`step ${i}`);
    yield;
  }
  return to;
}

describe("a calculation in steps", () => {
  it("gives the same result at once and step by step", async () => {
    expect(finish(count(3, []))).toBe(3);
    expect(await inSteps(count(3, []))).toBe(3);
  });

  it("lets others run between two steps", async () => {
    const seen: string[] = [];
    setImmediate(() => seen.push("other"));
    await inSteps(count(3, seen));
    expect(seen.indexOf("other")).toBeGreaterThan(0);
    expect(seen.indexOf("other")).toBeLessThan(seen.length - 1);
  });

  it("passes the error on", async () => {
    const failing = function* (): Steps<number> {
      yield;
      throw new Error("no");
    };
    await expect(inSteps(failing())).rejects.toThrow("no");
  });
});

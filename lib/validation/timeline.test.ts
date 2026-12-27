import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS } from "@/lib/demo-template";
import { starterSource } from "@/lib/timeline/source";
import { starterSegments } from "@/lib/timeline/starter";
import { BOTH_PARTS } from "@/lib/turnaround";
import { segmentElementSchema, timelineDraftSchema } from "./timeline";

// docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)".

const segments = starterSource(starterSegments("FR", BOTH_PARTS));
const ok = (change: object[], params: object = DEFAULT_TEMPLATE_PARAMS) => timelineDraftSchema.safeParse({ params, segments: change }).success;

describe("a saved timeline", () => {
  it("may be Ryanair's, or empty", () => {
    expect(ok(segments)).toBe(true);
    expect(ok([])).toBe(true);
  });

  it("has a name, a real colour and times within a day", () => {
    const [first] = segments;
    expect(ok([{ ...first, name: " " }])).toBe(false);
    expect(ok([{ ...first, color: "red" }])).toBe(false);
    expect(ok([{ ...first, start: { ...first.start, offsetMinutes: -1441 } }])).toBe(false);
    expect(ok([first], { ...DEFAULT_TEMPLATE_PARAMS, beforeArrivalMinutes: -1 })).toBe(false);
  });

  it("has parts one level deep, in the case of their segment", () => {
    const [a, b, c] = segments;
    expect(ok([a, { ...b, parentId: a.id }])).toBe(true);
    expect(ok([a, { ...b, parentId: a.id }, { ...c, parentId: b.id }])).toBe(false);
    expect(ok([a, { ...b, parentId: "nobody" }])).toBe(false);
    expect(ok([a, { ...b, parentId: a.id, case: "ARRIVAL_ONLY" }])).toBe(false);
    expect(ok([a, a])).toBe(false);
  });
});

describe("a ready-made segment", () => {
  it("needs a name, a colour and a place in the list", () => {
    expect(segmentElementSchema.parse({ name: " Tankolás ", color: "#fed7aa", order: "40" })).toEqual({ name: "Tankolás", color: "#fed7aa", order: 40 });
    expect(segmentElementSchema.safeParse({ name: "", color: "#fed7aa", order: "40" }).success).toBe(false);
    expect(segmentElementSchema.safeParse({ name: "Tankolás", color: "x", order: "1.5" }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { BOTH_PARTS } from "@/lib/turnaround";
import type { SegmentDef } from "./segments";
import { readSourceSegments, starterSource, toSource } from "./source";
import { RYANAIR_CODE, starterSegments } from "./starter";

// The segments in an airline's times (docs/tervek/feladat-idovonal.md, "Szakaszok").

const segment: SegmentDef = {
  id: "s1",
  case: "TURNAROUND",
  parentId: null,
  order: 1,
  name: "Beszállítás",
  color: "#0369a1",
  start: { anchor: "ARRIVAL", offsetMinutes: 10, milestoneId: "m1" },
  end: { anchor: "DEPARTURE", offsetMinutes: 0, milestoneId: "gone" },
};

describe("the segments kept with the times", () => {
  it("name their milestones by code; a link to a missing one is dropped", () => {
    const [source] = toSource([segment], [{ id: "m1", code: "FIRST_PAX_IN" }]);
    expect(source).toMatchObject({ id: "s1", name: "Beszállítás", color: "#0369a1" });
    expect(source.start).toEqual({ anchor: "ARRIVAL", offsetMinutes: 10, milestoneCode: "FIRST_PAX_IN" });
    expect(source.end.milestoneCode).toBeNull();
  });

  it("are read back as they were written", () => {
    const starter = starterSource(starterSegments(RYANAIR_CODE, BOTH_PARTS));
    expect(new Set(starter.map((s) => s.id)).size).toBe(starter.length);
    expect(readSourceSegments(JSON.parse(JSON.stringify(starter)))).toEqual(starter);
  });

  it("are none when empty or malformed", () => {
    expect(readSourceSegments(null)).toBeNull();
    expect(readSourceSegments([])).toBeNull();
    expect(readSourceSegments([{ id: "x" }])).toBeNull();
  });
});

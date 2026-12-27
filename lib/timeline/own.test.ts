import { describe, expect, it } from "vitest";
import { addMinutes } from "@/lib/turnaround";
import { describeEnd, endStamp, endText, followsMilestone, ownFrom, readEnd, readOwnSegments, toDefs, type OwnEnd } from "./own";
import type { SegmentDef } from "./segments";

// docs/spec/feladat-idovonal.md, "Egy járat szakaszai": the segments of one flight's task.

const day = "2026-10-01";
/** 12:00 and 12:25 in Budapest. */
const arrival = new Date("2026-10-01T10:00:00Z");
const flight = { arrivalAnchor: arrival, departureAnchor: addMinutes(arrival, 25) };
const plain: OwnEnd = { anchor: "ARRIVAL", offsetMinutes: 10, milestoneCode: null };
const linked: OwnEnd = { anchor: "DEPARTURE", offsetMinutes: -5, milestoneCode: "LAST_PAX_IN" };
const read = (text: string, end: OwnEnd = plain) => readEnd(text, end, "TURNAROUND", flight, day);

describe("what is typed over an end", () => {
  it("follows the flight as an offset", () => {
    expect(read("É+14")).toEqual({ ...plain, offsetMinutes: 14 });
    expect(read("i-5")).toEqual({ anchor: "DEPARTURE", offsetMinutes: -5, milestoneCode: null });
  });

  it("stays where the clock was set, in local time", () => {
    const end = read("12:17")!;
    expect(end).toEqual({ ...plain, fixedAt: "2026-10-01T10:17:00.000Z" });
    expect(endText(end, day)).toBe("12:17");
  });

  it("takes the day nearest to the flight around midnight", () => {
    const late = { arrivalAnchor: new Date("2026-10-01T21:50:00Z"), departureAnchor: null };
    const end = readEnd("0:15", plain, "ARRIVAL_ONLY", late, day)!;
    expect(end.fixedAt).toBe("2026-10-01T22:15:00.000Z");
    expect(endText(end, day)).toBe("10.02. 00:15");
    // The text as it was shown leaves the end alone.
    expect(readEnd("10.02. 00:15", end, "ARRIVAL_ONLY", late, day)).toBe(end);
  });

  it("is refused when it is no time, or counts from what the segment has not got", () => {
    for (const text of ["", "holnap", "25:00", "É+2000"]) expect(read(text)).toBeNull();
    expect(readEnd("I-5", plain, "ARRIVAL_ONLY", flight, day)).toBeNull();
    expect(readEnd("É+5", { ...plain, anchor: "DEPARTURE" }, "DEPARTURE_ONLY", flight, day)).toBeNull();
  });
});

describe("a linked end", () => {
  it("shows nothing while the milestone gives its time", () => {
    expect(followsMilestone(linked)).toBe(true);
    expect(endText(linked, day)).toBe("");
    expect(read("", linked)).toBe(linked);
  });

  it("keeps its link with a time of its own, and can be given back", () => {
    const own = read("I-10", linked)!;
    expect(own).toEqual({ anchor: "DEPARTURE", offsetMinutes: -10, milestoneCode: "LAST_PAX_IN", own: true });
    expect(followsMilestone(own)).toBe(false);
    const fixed = read("12:20", linked)!;
    expect(followsMilestone(fixed)).toBe(false);
    expect(followsMilestone(read("", own)!)).toBe(true);
    expect(followsMilestone(read("", fixed)!)).toBe(true);
  });
});

describe("the segments of a task", () => {
  const defs: SegmentDef[] = [
    { id: "s1", case: "TURNAROUND", parentId: null, order: 1, name: "beszállítás", color: null, start: { anchor: "ARRIVAL", offsetMinutes: 10, milestoneId: null }, end: { anchor: "DEPARTURE", offsetMinutes: -5, milestoneId: "m1" } },
  ];

  it("find their milestones in a new version of the template", () => {
    const own = ownFrom(defs, [{ id: "m1", code: "LAST_PAX_IN" }]);
    expect(toDefs(own, [{ id: "m1", code: "LAST_PAX_IN" }])).toEqual(defs);
    expect(toDefs(own, [{ id: "m2", code: "LAST_PAX_IN" }])[0].end.milestoneId).toBe("m2");
    expect(toDefs(own, [])[0].end.milestoneId).toBeNull();
  });

  it("are read back as they were stored", () => {
    const own = ownFrom(defs, [{ id: "m1", code: "LAST_PAX_IN" }]);
    const set = [{ ...own[0], start: read("12:12")!, end: read("I-10", linked)! }];
    expect(readOwnSegments(JSON.parse(JSON.stringify(set)))).toEqual(set);
    expect(readOwnSegments(null)).toBeNull();
  });
});

describe("the log", () => {
  const names = new Map([["LAST_PAX_IN", "Last pax in"]]);

  it("tells the three kinds of ends", () => {
    expect(describeEnd(plain, names, day)).toBe("É+10");
    expect(describeEnd(linked, names, day)).toBe("Last pax in");
    expect(describeEnd(read("12:17")!, names, day)).toBe("12:17 (rögzített)");
  });

  it("tells every state of an end apart", () => {
    const states = [plain, linked, read("I-5", linked)!, read("12:20", linked)!, read("12:21", linked)!];
    expect(new Set(states.map(endStamp)).size).toBe(states.length);
  });
});

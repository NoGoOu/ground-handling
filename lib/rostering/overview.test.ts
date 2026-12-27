import { describe, expect, it } from "vitest";
import { shiftAt } from "@/lib/rostering/daypart";
import { summarize, type OverviewPerson } from "@/lib/rostering/overview";

// The monthly overview (docs/tervek/beosztas-keszito.md, "Felület").

const settings = { dailyRestMinutes: 660, breakIsWork: true };
const person: OverviewPerson = { partTime: false, weeklyHours: 40, rhythm: { kind: "THREE_TWO", cycleStart: "2027-02-01" }, preference: "NIGHT", leaveDays: new Set(["2027-02-11", "2027-02-13"]) };
const shift = (day: string, from: number, to: number, training = false) => ({ ...shiftAt(day, from * 60, to * 60), training });
const month = { frameFirst: "2027-02-01", first: "2027-02-01", last: "2027-02-28" };

describe("the row of a person", () => {
  it("has the hours, the preference and the days outside the rhythm", () => {
    const shifts = [shift("2027-02-01", 19, 7), shift("2027-02-03", 13, 21), shift("2027-02-04", 9, 17, true), shift("2027-02-06", 19, 7)];
    const row = summarize(person, shifts, month, settings, new Map());
    // 20 workdays less one: the leave on a Saturday counts nothing.
    expect(row.targetMinutes).toBe(19 * 480);
    expect(row.plannedMinutes).toBe((12 + 8 + 8 + 12) * 60);
    expect(row.preference).toEqual({ met: 2, of: 3 });
    expect(row.offRhythm).toEqual(["2027-02-04"]);
    expect(row.problems).toEqual([]);
  });

  it("counts the earlier months of the frame to the hours only", () => {
    const shifts = [shift("2027-01-05", 8, 16), shift("2027-02-02", 8, 16)];
    const row = summarize({ ...person, preference: null, leaveDays: new Set() }, shifts, { ...month, frameFirst: "2027-01-01" }, settings, new Map());
    expect(row.targetMinutes).toBe(40 * 480);
    expect(row.plannedMinutes).toBe(16 * 60);
    expect(row.preference).toBeNull();
    expect(row.offRhythm).toEqual([]);
  });

  it("tells what breaks the labour code", () => {
    const row = summarize(person, [shift("2027-02-01", 14, 23), shift("2027-02-02", 6, 14)], month, settings, new Map());
    expect(row.problems).toEqual([{ rule: "DAILY_REST", day: "2027-02-02" }]);
  });
});

import { describe, expect, it } from "vitest";
import { minimumField, parseRosterSettings, parseWorker, WORKER_FIELDS, type WorkerFormInput } from "@/lib/validation/roster-maker";

// The forms of the roster maker (docs/tervek/beosztas-keszito.md, "A dolgozó beállításai").

const form = (values: Partial<WorkerFormInput>) => ({ ...Object.fromEntries(WORKER_FIELDS.map((key) => [key, ""])), employment: "FULL_TIME", weeklyHours: "40", rhythm: "THREE_TWO", cycleStart: "2027-01-01", ...values }) as WorkerFormInput;
const errorsOf = (values: Partial<WorkerFormInput>) => {
  const result = parseWorker(form(values));
  return "errors" in result ? Object.keys(result.errors) : [];
};

describe("the settings of a worker", () => {
  it("keep only what belongs to the rhythm", () => {
    expect(parseWorker(form({ start1: "08:00", end1: "16:00", preference: "NIGHT", note: " x " }))).toEqual({
      data: { employment: "FULL_TIME", weeklyHours: 40, rhythm: "THREE_TWO", cycleStart: "2027-01-01", preference: "NIGHT", note: "x", fixedDays: [] },
    });
    expect(parseWorker(form({ rhythm: "FIXED", start1: "08:00", end1: "16:00", start7: "19:00", end7: "07:00" }))).toMatchObject({
      data: { cycleStart: null, fixedDays: [{ weekday: 1, startMinutes: 480, endMinutes: 960 }, { weekday: 7, startMinutes: 1140, endMinutes: 420 }] },
    });
  });

  it("check the hours, the cycle and the fixed days", () => {
    expect(errorsOf({ weeklyHours: "30" })).toEqual(["weeklyHours"]);
    expect(errorsOf({ employment: "PART_TIME", weeklyHours: "40" })).toEqual(["weeklyHours"]);
    expect(errorsOf({ employment: "PART_TIME", weeklyHours: "20" })).toEqual([]);
    expect(errorsOf({ cycleStart: "" })).toEqual(["cycleStart"]);
    expect(errorsOf({ rhythm: "FIXED" })).toEqual(["fixedDays"]);
    expect(errorsOf({ rhythm: "FIXED", start1: "08:00" })).toEqual(["fixedDays"]);
    expect(errorsOf({ rhythm: "FIXED", start1: "08:00", end1: "21:00" })).toEqual(["fixedDays"]);
    expect(errorsOf({ rhythm: "FIXED", start1: "08:00", end1: "20:00" })).toEqual([]);
    expect(errorsOf({ employment: "X", rhythm: "Y", preference: "Z" })).toEqual(["employment", "rhythm", "preference"]);
  });
});

describe("the settings of the roster maker", () => {
  const parse = (values: Record<string, string>) => parseRosterSettings((name) => ({ dailyRestMinutes: "660", frameMonths: "1", ...values })[name] ?? "");
  it("read the counts of the week", () => {
    const result = parse({ breakIsWork: "on", [minimumField(7, "NIGHT")]: "3" });
    if ("errors" in result) throw new Error("errors");
    expect(result.data.breakIsWork).toBe(true);
    expect(result.data.minimums).toHaveLength(28);
    expect(result.data.minimums.filter((m) => m.people > 0)).toEqual([{ weekday: 7, daypart: "NIGHT", people: 3 }]);
  });

  it("stay within the law", () => {
    expect(parse({ dailyRestMinutes: "479" })).toMatchObject({ errors: { dailyRestMinutes: expect.any(String) } });
    expect(parse({ frameMonths: "5" })).toMatchObject({ errors: { frameMonths: expect.any(String) } });
    expect(parse({ [minimumField(1, "NIGHT")]: "-1" })).toMatchObject({ errors: { minimums: expect.any(String) } });
  });
});

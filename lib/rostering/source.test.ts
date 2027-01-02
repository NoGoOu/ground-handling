import { describe, expect, it } from "vitest";
import type { CalendarDayKind } from "@/lib/rostering/holidays";
import { SOURCE_WEEKS, sourceDays } from "@/lib/rostering/source";
import { weekdayIndex } from "@/lib/time";

// The day whose flights stand for a day to come (docs/spec/beosztas-keszito.md,
// "A beosztás elkészítése").

const none = new Map<string, CalendarDayKind>();
const TODAY = "2027-01-02";

describe("the day that stands for a day to come", () => {
  it("is the latest day of the same weekday that is over, then the ones before it", () => {
    const days = sourceDays("2027-01-12", TODAY, none);
    expect(days.slice(0, 3)).toEqual(["2026-12-29", "2026-12-22", "2026-12-15"]);
    expect(days).toHaveLength(SOURCE_WEEKS);
    expect(new Set(days.map(weekdayIndex))).toEqual(new Set([weekdayIndex("2027-01-12")]));
    // Today is not over yet.
    expect(sourceDays("2027-01-09", TODAY, none)[0]).not.toBe(TODAY);
    expect(sourceDays("2027-01-03", TODAY, none)[0]).toBe("2026-12-27");
  });

  it("is a holiday only when there is nothing else", () => {
    // January 1 and December 25 are Fridays.
    const days = sourceDays("2027-01-08", TODAY, none);
    expect(days[0]).toBe("2026-12-18");
    expect(days.slice(-2)).toEqual(["2027-01-01", "2026-12-25"]);
    expect(days).toHaveLength(SOURCE_WEEKS);
  });

  it("may be a holiday for a holiday", () => {
    // March 15 is a Monday, and so is March 29, Easter Monday.
    expect(sourceDays("2027-03-29", "2027-03-20", none)[0]).toBe("2027-03-15");
    expect(sourceDays("2027-03-22", "2027-03-20", none)[0]).toBe("2027-03-08");
  });

  it("follows the kept list before the law, and a moved rest day is no holiday", () => {
    const kept = new Map<string, CalendarDayKind>([
      ["2027-01-01", "WORKDAY"],
      ["2026-12-29", "HOLIDAY"],
      ["2026-12-28", "REST_DAY"],
    ]);
    expect(sourceDays("2027-01-08", TODAY, kept)[0]).toBe("2027-01-01");
    expect(sourceDays("2027-01-05", TODAY, kept)[0]).toBe("2026-12-22");
    expect(sourceDays("2027-01-04", TODAY, kept)[0]).toBe("2026-12-28");
  });
});

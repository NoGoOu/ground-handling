import { describe, expect, it } from "vitest";
import { easterSunday, generalWorkdays, isGeneralWorkday, statutoryHolidays, type CalendarDayKind } from "@/lib/rostering/holidays";

// The general working order (docs/tervek/beosztas-keszito.md, "Munkajogi keretek").

const none = new Map<string, CalendarDayKind>();

describe("the holidays of the law", () => {
  it("finds Easter", () => {
    expect([2024, 2025, 2026, 2027, 2038].map(easterSunday)).toEqual(["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2038-04-25"]);
  });

  it("lists the days of 2027", () => {
    expect(statutoryHolidays(2027)).toEqual([
      "2027-01-01",
      "2027-03-15",
      "2027-03-26",
      "2027-03-29",
      "2027-05-01",
      "2027-05-17",
      "2027-08-20",
      "2027-10-23",
      "2027-11-01",
      "2027-12-24",
      "2027-12-25",
      "2027-12-26",
    ]);
  });

  it("has December 24 from 2026", () => {
    expect(statutoryHolidays(2025)).not.toContain("2025-12-24");
    expect(statutoryHolidays(2026)).toContain("2026-12-24");
  });
});

describe("the general working order", () => {
  it("leaves out weekends and holidays", () => {
    expect(generalWorkdays("2027-01-01", "2027-01-31", none)).toBe(20);
    // December 24 is a Friday in 2027; the 25th and the 26th are a weekend.
    expect(generalWorkdays("2027-12-01", "2027-12-31", none)).toBe(22);
  });

  it("follows the kept list before the law", () => {
    const moved = new Map<string, CalendarDayKind>([
      ["2027-01-02", "WORKDAY"],
      ["2027-01-04", "REST_DAY"],
      ["2027-01-05", "HOLIDAY"],
      ["2027-03-15", "WORKDAY"],
    ]);
    expect(isGeneralWorkday("2027-01-02", moved)).toBe(true);
    expect(isGeneralWorkday("2027-01-04", moved)).toBe(false);
    expect(isGeneralWorkday("2027-01-05", moved)).toBe(false);
    expect(isGeneralWorkday("2027-03-15", moved)).toBe(true);
    expect(isGeneralWorkday("2027-01-06", moved)).toBe(true);
  });
});

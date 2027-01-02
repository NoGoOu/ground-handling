import { describe, expect, it } from "vitest";
import type { CalendarDayKind } from "@/lib/rostering/holidays";
import { flightsPerDay, FULL_DAY_PERCENT, SOURCE_WEEKS, sourceDays } from "@/lib/rostering/source";
import { addDays, parseLocalDateTime, weekdayIndex } from "@/lib/time";

// The day whose flights stand for a day to come (docs/spec/beosztas-keszito.md,
// "A beosztás elkészítése"; docs/tervek/szerver.md, "A mintanap").

const none = new Map<string, CalendarDayKind>();
const TODAY = "2027-01-02";

/** The same number of flights on every day of the year before, but for the ones given. */
function flights(today = TODAY, other: Record<string, number> = {}): Map<string, number> {
  const days = Array.from({ length: 365 }, (_, i) => [addDays(today, -i), 50] as const);
  return new Map([...days, ...Object.entries(other)]);
}

describe("the day that stands for a day to come", () => {
  it("is the latest day of the same weekday that is over, then the ones before it", () => {
    const days = sourceDays("2027-01-12", TODAY, none, flights());
    expect(days.slice(0, 3)).toEqual(["2026-12-29", "2026-12-22", "2026-12-15"]);
    expect(days).toHaveLength(SOURCE_WEEKS);
    expect(new Set(days.map(weekdayIndex))).toEqual(new Set([weekdayIndex("2027-01-12")]));
    // Today is not over yet.
    expect(sourceDays("2027-01-09", TODAY, none, flights())[0]).not.toBe(TODAY);
    expect(sourceDays("2027-01-03", TODAY, none, flights())[0]).toBe("2026-12-27");
  });

  it("is a holiday only when there is nothing else", () => {
    // January 1 and December 25 are Fridays, and so is October 23.
    const days = sourceDays("2027-01-08", TODAY, none, flights());
    expect(days[0]).toBe("2026-12-18");
    expect(days.slice(-3)).toEqual(["2027-01-01", "2026-12-25", "2026-10-23"]);
    expect(days).toHaveLength(SOURCE_WEEKS);
  });

  it("may be a holiday for a holiday", () => {
    // March 15 is a Monday, and so is March 29, Easter Monday.
    expect(sourceDays("2027-03-29", "2027-03-20", none, flights("2027-03-20"))[0]).toBe("2027-03-15");
    expect(sourceDays("2027-03-22", "2027-03-20", none, flights("2027-03-20"))[0]).toBe("2027-03-08");
  });

  it("follows the kept list before the law, and a moved rest day is no holiday", () => {
    const kept = new Map<string, CalendarDayKind>([
      ["2027-01-01", "WORKDAY"],
      ["2026-12-29", "HOLIDAY"],
      ["2026-12-28", "REST_DAY"],
    ]);
    expect(sourceDays("2027-01-08", TODAY, kept, flights())[0]).toBe("2027-01-01");
    expect(sourceDays("2027-01-05", TODAY, kept, flights())[0]).toBe("2026-12-22");
    expect(sourceDays("2027-01-04", TODAY, kept, flights())[0]).toBe("2026-12-28");
  });

  it("is an incomplete day only when no full one is left, but before a holiday", () => {
    // Tuesdays: the collecting began on December 29, and stood on December 22.
    const some = flights(TODAY, { "2026-12-29": 20, "2026-12-22": 29 });
    const days = sourceDays("2027-01-12", TODAY, none, some);
    expect(days[0]).toBe("2026-12-15");
    expect(days.slice(-2)).toEqual(["2026-12-29", "2026-12-22"]);
    // Fridays: one full holiday, one incomplete working day.
    const fridays = new Map([
      ["2027-01-01", 50],
      ["2026-12-18", 10],
    ]);
    expect(sourceDays("2027-01-08", TODAY, none, fridays)).toEqual(["2026-12-18", "2027-01-01"]);
  });

  it("is full from the given share of the busiest day of its weekday on, holidays too", () => {
    const share = (count: number) => sourceDays("2027-01-12", TODAY, none, new Map([["2026-12-29", count], ["2026-10-06", 100], ["2026-12-28", 500]]))[0];
    expect(share(FULL_DAY_PERCENT)).toBe("2026-12-29");
    expect(share(FULL_DAY_PERCENT - 1)).toBe("2026-10-06");
    // January 1 is the busiest Friday here.
    const fridays = new Map([["2027-01-01", 100], ["2026-12-18", 50], ["2026-12-11", 70]]);
    expect(sourceDays("2027-01-08", TODAY, none, fridays)).toEqual(["2026-12-11", "2026-12-18", "2027-01-01"]);
  });

  it("puts an incomplete holiday behind a full day for a holiday as well", () => {
    const some = flights("2027-03-20", { "2027-03-15": 5 });
    const days = sourceDays("2027-03-29", "2027-03-20", none, some);
    expect(days[0]).toBe("2027-03-08");
    expect(days.at(-1)).toBe("2027-03-15");
  });

  it("had flights, and is at most sixteen weeks old", () => {
    expect(SOURCE_WEEKS).toBe(16);
    const oldest = addDays("2026-12-29", -7 * 15);
    expect(sourceDays("2027-01-12", TODAY, none, new Map([[oldest, 1]]))).toEqual([oldest]);
    expect(sourceDays("2027-01-12", TODAY, none, new Map([[addDays(oldest, -7), 50]]))).toEqual([]);
    expect(sourceDays("2027-01-12", TODAY, none, new Map())).toEqual([]);
  });
});

describe("the flights of a day", () => {
  const at = (time: string) => parseLocalDateTime(time)!;
  const flight = (sta: string | null, std: string | null, cancelled: { arrivalCancelled?: boolean; departureCancelled?: boolean } = {}) => ({
    sta: sta ? at(sta) : null,
    std: std ? at(std) : null,
    arrivalCancelled: false,
    departureCancelled: false,
    ...cancelled,
  });

  it("are counted once a day, on the local day, without the cancelled parts", () => {
    const counts = flightsPerDay([
      flight("2026-12-15T10:00", "2026-12-15T10:40"),
      flight("2026-12-15T23:30", "2026-12-16T06:00"),
      flight(null, "2026-12-16T00:10"),
      flight("2026-12-17T10:00", "2026-12-17T10:40", { arrivalCancelled: true, departureCancelled: true }),
      flight("2026-12-17T10:00", "2026-12-18T10:40", { departureCancelled: true }),
    ]);
    expect([...counts]).toEqual([
      ["2026-12-15", 2],
      ["2026-12-16", 2],
      ["2026-12-17", 1],
    ]);
  });
});

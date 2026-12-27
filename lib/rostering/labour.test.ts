import { describe, expect, it } from "vitest";
import type { CalendarDayKind } from "@/lib/rostering/holidays";
import {
  blockersOf,
  breakMinutesOf,
  checkRoster,
  dailyMinutes,
  frameMinutes,
  frameOf,
  leaveMinutes,
  lengthOf,
  sundaysOfMonth,
  workMinutesOf,
  type WorkShift,
} from "@/lib/rostering/labour";
import { addDays, parseLocalDateTime } from "@/lib/time";

// The labour code (docs/tervek/beosztas-keszito.md, "Munkajogi keretek").

const settings = { dailyRestMinutes: 660, breakIsWork: true };
const none = new Map<string, CalendarDayKind>();

/** A shift from local times; an end not after the start is on the next day. */
function shift(day: string, from: string, to: string): WorkShift {
  return { day, start: parseLocalDateTime(`${day}T${from}`)!, end: parseLocalDateTime(`${to > from ? day : addDays(day, 1)}T${to}`)! };
}
const days = (first: string, count: number) => Array.from({ length: count }, (_, i) => shift(addDays(first, i), "08:00", "16:00"));
const january = { first: "2027-01-01", last: "2027-01-31", settings, partTime: false };
const rules = (shifts: WorkShift[], more = {}) => checkRoster({ ...january, shifts, ...more }).map((p) => `${p.day} ${p.rule}`);

describe("daily working time", () => {
  it("is at least 4 and at most 12 hours", () => {
    expect(blockersOf(shift("2027-01-05", "08:00", "12:00"), [], settings, false)).toEqual([]);
    expect(blockersOf(shift("2027-01-05", "08:00", "11:59"), [], settings, false)).toEqual(["DAILY_MIN"]);
    expect(blockersOf(shift("2027-01-05", "08:00", "11:59"), [], settings, true)).toEqual([]);
    expect(blockersOf(shift("2027-01-05", "08:00", "20:00"), [], settings, false)).toEqual([]);
    expect(blockersOf(shift("2027-01-05", "08:00", "20:01"), [], settings, false)).toEqual(["DAILY_MAX"]);
    expect(rules([shift("2027-01-05", "08:00", "11:59"), shift("2027-01-07", "08:00", "20:01")])).toEqual(["2027-01-05 DAILY_MIN", "2027-01-07 DAILY_MAX"]);
  });

  it("is real time on the nights the clocks change", () => {
    // March 28 and October 31, 2027 are the days of the change.
    expect(lengthOf(shift("2027-03-27", "19:00", "07:00"))).toBe(11 * 60);
    expect(blockersOf(shift("2027-10-30", "19:00", "07:00"), [], settings, false)).toEqual(["DAILY_MAX"]);
    expect(blockersOf(shift("2027-10-30", "19:00", "06:00"), [], settings, false)).toEqual([]);
  });
});

describe("daily rest", () => {
  const first = shift("2027-01-05", "10:00", "20:00");

  it("is 11 hours, on both sides", () => {
    expect(blockersOf(shift("2027-01-06", "07:00", "15:00"), [first], settings, false)).toEqual([]);
    expect(blockersOf(shift("2027-01-06", "06:59", "15:00"), [first], settings, false)).toEqual(["DAILY_REST"]);
    expect(blockersOf(first, [shift("2027-01-06", "06:59", "15:00")], settings, false)).toEqual(["DAILY_REST"]);
    expect(rules([first, shift("2027-01-06", "06:59", "15:00")])).toEqual(["2027-01-06 DAILY_REST"]);
  });

  it("loses an hour on the spring night", () => {
    const evening = shift("2027-03-27", "10:00", "20:00");
    expect(blockersOf(shift("2027-03-28", "07:00", "15:00"), [evening], settings, false)).toContain("DAILY_REST");
    expect(blockersOf(shift("2027-03-28", "08:00", "15:00"), [evening], settings, false)).toEqual([]);
  });

  it("may be shorter as a setting, with 22 hours for two in a row", () => {
    const reduced = { ...settings, dailyRestMinutes: 480 };
    const second = shift("2027-01-06", "04:00", "12:00"); // 8 hours after the first
    expect(blockersOf(second, [first], reduced, false)).toEqual([]);
    expect(blockersOf(shift("2027-01-07", "02:00", "10:00"), [first, second], reduced, false)).toEqual([]); // 14 hours: 22 together
    expect(blockersOf(shift("2027-01-07", "01:59", "10:00"), [first, second], reduced, false)).toEqual(["DAILY_REST"]);
  });

  it("does not blame a new shift for an old short rest", () => {
    const old = [first, shift("2027-01-06", "05:00", "13:00")];
    expect(blockersOf(shift("2027-01-07", "08:00", "16:00"), old, settings, false)).toEqual([]);
  });
});

describe("days in a row", () => {
  it("are at most six, also across the start of the month", () => {
    const five = days("2027-01-11", 5);
    expect(blockersOf(shift("2027-01-16", "08:00", "16:00"), five, settings, false)).toEqual([]);
    const six = days("2027-01-11", 6);
    expect(blockersOf(shift("2027-01-17", "08:00", "16:00"), six, settings, false)).toEqual(["CONSECUTIVE"]);
    expect(blockersOf(shift("2027-01-14", "08:00", "16:00"), [...days("2027-01-11", 3), ...days("2027-01-15", 3)], settings, false)).toEqual(["CONSECUTIVE"]);
    expect(rules(days("2027-01-11", 6))).toEqual([]);
    expect(rules(days("2027-01-11", 7))).toEqual(["2027-01-17 CONSECUTIVE"]);
    expect(rules(days("2026-12-27", 7))).toEqual(["2027-01-02 CONSECUTIVE"]);
  });
});

describe("Sundays", () => {
  const sundays = ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"];

  it("are the Sundays of the month", () => {
    expect(sundaysOfMonth("2027-01-15")).toEqual(sundays);
    expect(sundaysOfMonth("2027-02-01")).toEqual(["2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28"]);
  });

  it("are off at least once a month", () => {
    const worked = sundays.map((day) => shift(day, "08:00", "16:00"));
    expect(blockersOf(worked[3], worked.slice(0, 3), settings, false)).toEqual([]);
    expect(blockersOf(worked[4], worked.slice(0, 4), settings, false)).toEqual(["SUNDAY"]);
    expect(rules(worked)).toEqual(["2027-01-31 SUNDAY"]);
    expect(rules(worked.slice(1))).toEqual([]);
  });
});

describe("the averages of the frame", () => {
  it("allows 48 hours a week", () => {
    // 28 days: 192 hours are 16 × 12.
    const february = { first: "2027-02-01", last: "2027-02-28" };
    const twelve = Array.from({ length: 28 }, (_, i) => addDays("2027-02-01", i))
      .filter((_, i) => i % 7 < 4)
      .map((day) => shift(day, "07:00", "19:00"));
    expect(twelve).toHaveLength(16);
    expect(rules(twelve, february)).toEqual([]);
    expect(rules([...twelve, shift("2027-02-26", "07:00", "11:00")], february)).toEqual(["2027-02-01 WEEKLY_AVERAGE"]);
  });

  it("wants two rest days a week; leave is not a rest day", () => {
    const february = { first: "2027-02-01", last: "2027-02-28" };
    const sixes = Array.from({ length: 28 }, (_, i) => addDays("2027-02-01", i)).filter((_, i) => i % 7 < 5);
    const shifts = sixes.map((day) => shift(day, "08:00", "14:00"));
    expect(rules(shifts, february)).toEqual([]);
    expect(rules([...shifts, shift("2027-02-06", "08:00", "14:00")], february)).toEqual(["2027-02-01 REST_DAYS"]);
    expect(rules(shifts.slice(5), { ...february, leaveDays: new Set(sixes.slice(0, 5)) })).toEqual([]);
  });
});

describe("hours", () => {
  it("counts the break as a setting", () => {
    expect([360, 361, 540, 541].map(breakMinutesOf)).toEqual([0, 20, 20, 45]);
    const twelve = shift("2027-01-05", "07:00", "19:00");
    expect(workMinutesOf(twelve, settings)).toBe(720);
    expect(workMinutesOf(twelve, { breakIsWork: false })).toBe(675);
  });

  it("of the frame are its workdays by the daily working time", () => {
    expect(frameMinutes("2027-01-01", "2027-01-31", 40, none)).toBe(20 * 480);
    expect(frameMinutes("2027-01-01", "2027-01-31", 20, none)).toBe(20 * 240);
    expect(dailyMinutes(30)).toBe(360);
    // December 24, 2026 is a holiday: 21 workdays, not 22.
    expect(frameMinutes("2026-12-01", "2026-12-31", 40, none)).toBe(21 * 480);
  });

  it("of leave are its workdays", () => {
    const week = Array.from({ length: 7 }, (_, i) => addDays("2027-01-11", i));
    expect(leaveMinutes(week, "2027-01-01", "2027-01-31", 40, none)).toBe(5 * 480);
    expect(leaveMinutes(week, "2027-01-01", "2027-01-12", 20, none)).toBe(2 * 240);
  });

  it("the frames start in January", () => {
    expect(frameOf("2027-02", 1)).toEqual({ first: "2027-02-01", last: "2027-02-28" });
    expect(frameOf("2027-02", 4)).toEqual({ first: "2027-01-01", last: "2027-04-30" });
    expect(frameOf("2027-12", 3)).toEqual({ first: "2027-10-01", last: "2027-12-31" });
  });
});

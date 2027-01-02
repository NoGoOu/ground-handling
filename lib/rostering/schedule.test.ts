import { describe, expect, it } from "vitest";
import type { CalendarDayKind } from "@/lib/rostering/holidays";
import { daysOfLeaves, ownRightRequests, type LeaveItem } from "@/lib/rostering/leave";
import { changeTooLate, dueSteps, dueTimes, monthRange, nextStep, periodWithout, publishTooLate, takeBackPeriod } from "@/lib/rostering/schedule";
import { parseLocalDateTime } from "@/lib/time";

// The monthly run and the leave (docs/spec/beosztas-keszito.md, "A beosztás
// elkészítése", "Szabadság").

const at = (text: string) => parseLocalDateTime(text)!;
const long = at("2026-01-01T00:00");
const none = new Map();
const steps = (now: string, states = none, enabled = long) => dueSteps(at(now), enabled, states).map((s) => `${s.month} ${s.step}`);

describe("the monthly run", () => {
  it("falls due on the 1st and the 10th at 03:00 of the month before", () => {
    expect(dueTimes("2027-01")).toEqual({ draft: at("2026-12-01T03:00"), publish: at("2026-12-10T03:00") });
    expect(monthRange("2028-02")).toEqual({ first: "2028-02-01", last: "2028-02-29" });
  });

  it("makes the draft from the 1st and publishes from the 10th", () => {
    const drafted = new Map([["2027-02", { drafted: true, made: true, published: false }]]);
    expect(steps("2027-01-01T02:59")).toEqual([]);
    expect(steps("2027-01-01T03:00")).toEqual(["2027-02 DRAFT"]);
    expect(steps("2027-01-05T12:00", drafted)).toEqual([]);
    expect(steps("2027-01-10T03:00", drafted)).toEqual(["2027-02 PUBLISH"]);
    expect(steps("2027-01-20T03:00", new Map([["2027-02", { drafted: true, made: true, published: true }]]))).toEqual([]);
  });

  it("makes up for both when the app was off, but not for a month that has begun", () => {
    expect(steps("2027-01-28T09:00")).toEqual(["2027-02 DRAFT", "2027-02 PUBLISH"]);
    expect(steps("2027-02-01T00:30")).toEqual([]);
  });

  it("does nothing that fell due before it was switched on", () => {
    expect(steps("2026-12-27T20:00", none, at("2026-12-27T19:00"))).toEqual([]);
    expect(steps("2027-01-01T03:00", none, at("2026-12-27T19:00"))).toEqual(["2027-02 DRAFT"]);
    // Switched on on the 5th: published on the 10th, but never a month nobody made.
    const enabled = at("2027-01-05T00:00");
    const byHand = new Map([["2027-02", { drafted: false, made: true, published: false }]]);
    expect(steps("2027-01-06T03:00", none, enabled)).toEqual([]);
    expect(steps("2027-01-10T03:00", none, enabled)).toEqual(["2027-02 DRAFT", "2027-02 PUBLISH"]);
    expect(steps("2027-01-10T03:00", byHand, enabled)).toEqual(["2027-02 PUBLISH"]);
    // Made early by hand: the draft of the 1st still comes, with the requests since.
    expect(steps("2027-01-01T03:00", byHand)).toEqual(["2027-02 DRAFT"]);
  });

  it("tells the next step", () => {
    expect(nextStep(at("2026-12-27T20:00"), none)).toEqual({ month: "2027-02", step: "DRAFT", at: at("2027-01-01T03:00") });
    expect(nextStep(at("2027-01-02T20:00"), none)).toEqual({ month: "2027-02", step: "PUBLISH", at: at("2027-01-10T03:00") });
    expect(nextStep(at("2027-01-02T20:00"), new Map([["2027-02", { drafted: true, made: true, published: true }]]))).toMatchObject({ month: "2027-03", step: "DRAFT" });
  });
});

describe("telling the roster and changing it", () => {
  it("is late under 96 and 168 hours", () => {
    expect(changeTooLate(at("2027-01-09T06:00"), at("2027-01-05T06:00"))).toBe(false);
    expect(changeTooLate(at("2027-01-09T06:00"), at("2027-01-05T06:01"))).toBe(true);
    // It has begun: only put right afterwards.
    expect(changeTooLate(at("2027-01-09T06:00"), at("2027-01-09T06:00"))).toBe(false);
    expect(publishTooLate("2027-01-08", at("2027-01-01T00:00"))).toBe(false);
    expect(publishTooLate("2027-01-08", at("2027-01-01T00:01"))).toBe(true);
  });
});

describe("the seven days of the worker", () => {
  const calendar = new Map<string, CalendarDayKind>();
  const leave = (id: string, firstDay: string, lastDay: string, askedOn: string, status: LeaveItem["status"] = "REQUESTED"): LeaveItem => ({ id, firstDay, lastDay, askedOn, status });
  const own = (...requests: LeaveItem[]) => [...ownRightRequests(requests, calendar)].sort();

  it("need 15 days' notice", () => {
    expect(own(leave("a", "2027-02-15", "2027-02-16", "2027-01-31"))).toEqual(["a"]);
    expect(own(leave("a", "2027-02-15", "2027-02-16", "2027-02-01"))).toEqual([]);
  });

  it("are seven workdays in two parts a year; the rejected ones do not count", () => {
    const week = leave("week", "2027-02-01", "2027-02-07", "2027-01-01", "APPROVED");
    expect(own(week, leave("two", "2027-03-01", "2027-03-02", "2027-01-02"))).toEqual(["two", "week"]);
    expect(own(week, leave("three", "2027-03-01", "2027-03-03", "2027-01-02"))).toEqual(["week"]);
    expect(own(leave("no", "2027-02-01", "2027-02-07", "2027-01-01", "REJECTED"), leave("a", "2027-03-01", "2027-03-07", "2027-01-02"))).toEqual(["a"]);
    const days = ["2027-03-01", "2027-04-01", "2027-05-03"].map((day, i) => leave(`d${i}`, day, day, "2027-01-02"));
    expect(own(...days)).toEqual(["d0", "d1"]);
    expect(own(...days, leave("next", "2028-01-10", "2028-01-10", "2027-01-02"))).toEqual(["d0", "d1", "next"]);
  });

  it("lists the days of leaves", () => {
    expect([...daysOfLeaves([{ firstDay: "2027-02-27", lastDay: "2027-03-01" }])]).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
  });
});

// docs/tervek/szerver.md, "Publikálás visszavonása a tesztben"
describe("taking back a publication", () => {
  const january = { start: "2027-01-04", end: "2027-01-31" };
  const period = (start: string, end: string) => ({ start, end });

  it("is for the days of the month after today", () => {
    expect(takeBackPeriod("2027-01", "2027-01-03")).toEqual(january);
    expect(takeBackPeriod("2027-02", "2027-01-03")).toEqual(period("2027-02-01", "2027-02-28"));
    expect(takeBackPeriod("2027-01", "2027-01-30")).toEqual(period("2027-01-31", "2027-01-31"));
    expect(takeBackPeriod("2027-01", "2027-01-31")).toBeNull();
    expect(takeBackPeriod("2026-12", "2027-01-03")).toBeNull();
  });

  it("shortens the period to today, or leaves nothing of it", () => {
    expect(periodWithout(period("2027-01-01", "2027-01-31"), january)).toEqual([period("2027-01-01", "2027-01-03")]);
    expect(periodWithout(period("2027-01-04", "2027-01-31"), january)).toEqual([]);
    expect(periodWithout(period("2027-01-10", "2027-01-20"), january)).toEqual([]);
  });

  it("keeps the days of other months", () => {
    expect(periodWithout(period("2026-12-15", "2027-02-14"), january)).toEqual([period("2026-12-15", "2027-01-03"), period("2027-02-01", "2027-02-14")]);
    expect(periodWithout(period("2027-01-20", "2027-02-14"), january)).toEqual([period("2027-02-01", "2027-02-14")]);
    expect(periodWithout(period("2027-02-01", "2027-02-28"), january)).toEqual([period("2027-02-01", "2027-02-28")]);
  });
});

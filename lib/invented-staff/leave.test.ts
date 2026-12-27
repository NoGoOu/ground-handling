import { describe, expect, it } from "vitest";
import { daysBetween } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import { APPROVED_SHARE, LEAVE_DAYS_PER_MONTH, leaveMonths, leaveOfMonth, monthFactor } from "./leave";

// Random leave of the invented staff (docs/tervek/pi-teszt.md, "2. Kitalált személyzet").

const people = Array.from({ length: 400 }, (_, i) => `K-${i}`);
const months = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`);
const all = months.flatMap((month) => people.map((code) => ({ month, leave: leaveOfMonth(code, month) })));
const daysOf = (rows: typeof all) => rows.flatMap((x) => x.leave).reduce((sum, x) => sum + daysBetween(x.firstDay, x.lastDay) + 1, 0);

describe("random leave", () => {
  it("is about two days a month over a year, more in the summer and in December", () => {
    expect(months.reduce((sum, month) => sum + monthFactor(Number(month.slice(5))), 0)).toBeCloseTo(12);
    expect(Math.abs(daysOf(all) / all.length - LEAVE_DAYS_PER_MONTH)).toBeLessThan(0.15);
    const average = (month: string) => daysOf(all.filter((x) => x.month === month)) / people.length;
    for (const busy of ["2027-07", "2027-08", "2027-12"]) for (const quiet of ["2027-02", "2027-10"]) expect(average(busy)).toBeGreaterThan(1.5 * average(quiet));
  });

  it("has weeks at once now and then, and is mostly approved", () => {
    const leave = all.flatMap((x) => x.leave);
    const long = leave.filter((x) => daysBetween(x.firstDay, x.lastDay) >= 6).length / leave.length;
    expect(long).toBeGreaterThan(0.02);
    expect(long).toBeLessThan(0.15);
    expect(Math.abs(leave.filter((x) => x.approved).length / leave.length - APPROVED_SHARE)).toBeLessThan(0.03);
  });

  it("stays in its month, one leave apart from the other", () => {
    for (const { month, leave } of all) {
      for (const [i, x] of leave.entries()) {
        expect([x.firstDay.slice(0, 7), x.lastDay.slice(0, 7)]).toEqual([month, month]);
        expect(x.firstDay <= x.lastDay).toBe(true);
        if (i > 0) expect(x.firstDay > addDays(leave[i - 1].lastDay, 1)).toBe(true);
      }
    }
  });

  it("comes out the same again", () => {
    expect(leaveOfMonth("K-7", "2027-07")).toEqual(leaveOfMonth("K-7", "2027-07"));
    expect(leaveMonths("2026-12-31")).toEqual(["2027-01", "2027-02", "2027-03"]);
  });
});

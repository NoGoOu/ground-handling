import { describe, expect, it } from "vitest";
import { parseLocalDateTime } from "@/lib/time";
import { isDue, modeAt } from "./due";

const at = (time: string) => parseLocalDateTime(`2027-03-10T${time}`)!;
const state = { enabled: true, lastRunAt: at("10:00"), lastDay: "2027-03-10", refreshedAt: null };

describe("when the dispatcher runs", () => {
  it("every five minutes, and at once after a refresh", () => {
    expect(isDue(state, at("10:04"))).toBe(false);
    expect(isDue(state, at("10:05"))).toBe(true);
    expect(isDue({ ...state, refreshedAt: at("10:01") }, at("10:02"))).toBe(true);
    expect(isDue({ ...state, refreshedAt: at("09:59") }, at("10:02"))).toBe(false);
  });

  it("the daily run at 03:00, or later when it was missed", () => {
    const night = { ...state, lastRunAt: at("02:58"), lastDay: "2027-03-09" };
    expect([isDue(night, at("02:59")), modeAt("2027-03-09", at("02:59"))]).toEqual([false, "ROUND"]);
    expect([isDue(night, at("03:00")), modeAt("2027-03-09", at("03:00"))]).toEqual([true, "DAILY"]);
    expect(modeAt("2027-03-09", at("09:30"))).toBe("DAILY");
  });

  it("never while it is switched off, at once when it is switched on", () => {
    expect(isDue({ ...state, enabled: false }, at("12:00"))).toBe(false);
    expect(isDue({ enabled: true, lastRunAt: null, lastDay: null, refreshedAt: null }, at("12:00"))).toBe(true);
  });
});

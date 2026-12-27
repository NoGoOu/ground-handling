import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MULTIPLE_SCORING, DEFAULT_OJT_REQUIREMENT } from "@/lib/exams/defaults";
import { DEFAULT_PLANNING_SETTINGS } from "@/lib/planning/settings";
import { DEFAULT_ROSTER_SETTINGS } from "@/lib/rostering/settings";
import {
  DEFAULT_CALENDAR_REFRESH_MINUTES,
  DEFAULT_EQUIPMENT_WARNING_DAYS,
  DEFAULT_EXPIRY_WARNING_DAYS,
  DEFAULT_SLOT_TOLERANCE_MINUTES,
} from "@/lib/settings";
import { BUD_STATION_ID } from "@/lib/stations";
import { DEVIATION_THRESHOLDS } from "@/lib/turnaround";

// The constant in the code is the source of a default value; where the schema
// gives it too (@default), the two must agree (CLAUDE.md, "Egy tény, egy hely").

vi.mock("@/lib/db", () => ({ prisma: {} }));

const schema = readFileSync(path.resolve(import.meta.dirname, "../prisma/schema.prisma"), "utf8");

/** The number defaults of a model, by field. */
function numberDefaults(model: string): Record<string, number> {
  const body = new RegExp(`^model ${model} \\{$([\\s\\S]*?)^\\}`, "m").exec(schema)![1];
  return Object.fromEntries([...body.matchAll(/^ +(\w+) +Int\b.*@default\((-?\d+)\)/gm)].map(([, field, value]) => [field, Number(value)]));
}

describe("the defaults in the schema", () => {
  // toEqual on the whole model: a new default without a constant fails too.
  it("agree with the settings", () => {
    expect(numberDefaults("Setting")).toEqual({ calendarRefreshMinutes: DEFAULT_CALENDAR_REFRESH_MINUTES });
    expect(numberDefaults("StationSetting")).toEqual({
      deviationGreenMaxMinutes: DEVIATION_THRESHOLDS.greenMax,
      deviationYellowMaxMinutes: DEVIATION_THRESHOLDS.yellowMax,
      expiryWarningDays: DEFAULT_EXPIRY_WARNING_DAYS,
      equipmentWarningDays: DEFAULT_EQUIPMENT_WARNING_DAYS,
      slotToleranceMinutes: DEFAULT_SLOT_TOLERANCE_MINUTES,
    });
  });

  it("agree with the planning settings", () => {
    expect(numberDefaults("PlanningSetting")).toEqual(DEFAULT_PLANNING_SETTINGS);
  });

  it("agree with the settings of the roster maker", () => {
    const { dailyRestMinutes, frameMonths, breakIsWork } = DEFAULT_ROSTER_SETTINGS;
    expect(numberDefaults("RosterSetting")).toEqual({ dailyRestMinutes, frameMonths });
    expect(/breakIsWork +Boolean +@default\((\w+)\)/.exec(schema)?.[1]).toBe(String(breakIsWork));
  });

  it("agree with the OJT requirement", () => {
    expect(numberDefaults("Training")).toEqual({
      ojtRequiredCount: DEFAULT_OJT_REQUIREMENT.requiredCount,
      ojtMinCompletenessPercent: DEFAULT_OJT_REQUIREMENT.minCompletenessPercent,
      ojtMinOnTimePercent: DEFAULT_OJT_REQUIREMENT.minOnTimePercent,
    });
  });

  it("agree with the scoring of an exam sheet", () => {
    expect(/multipleScoring +MultipleChoiceScoring +@default\((\w+)\)/.exec(schema)?.[1]).toBe(DEFAULT_MULTIPLE_SCORING);
  });

  it("agree with the station", () => {
    const stations = [...schema.matchAll(/^ +stationId +String.*@default\("([^"]*)"\)/gm)].map(([, id]) => id);
    expect(stations.length).toBeGreaterThan(5);
    expect(new Set(stations)).toEqual(new Set([BUD_STATION_ID]));
  });
});

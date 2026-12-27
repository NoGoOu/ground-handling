import { LABOUR } from "@/lib/rostering/limits";

// The planner's rules (docs/spec/tervezo.md, "Tervezési beállítások"); the
// shift lengths and the breaks are those of the labour code
// (docs/tervek/beosztas-keszito.md, "Munkajogi keretek"). A plan day keeps a
// copy from its calculation.

export interface PlanningSettings {
  minShiftMinutes: number;
  maxShiftMinutes: number;
  breakMinutes: number;
  /** A shift longer than this needs a break. */
  breakAfterMinutes: number;
  /** A shift longer than `extraBreakAfterMinutes` needs this much more, in one piece with the break or later. */
  extraBreakMinutes: number;
  extraBreakAfterMinutes: number;
  /** The break starts this long after the start of the shift, at the earliest and at the latest. */
  breakEarliestMinutes: number;
  breakLatestMinutes: number;
  /** Rest between two tasks; only one of rest and overlap may be above zero. */
  restMinutes: number;
  /** Allowed overlap of two tasks. */
  overlapMinutes: number;
  /** Positions allowed above the minimum, for an even load. */
  extraPositions: number;
}

export const DEFAULT_PLANNING_SETTINGS: PlanningSettings = {
  minShiftMinutes: LABOUR.minDailyMinutes,
  maxShiftMinutes: LABOUR.maxDailyMinutes,
  breakMinutes: LABOUR.breakMinutes,
  breakAfterMinutes: LABOUR.breakAfterMinutes,
  extraBreakMinutes: LABOUR.extraBreakMinutes,
  extraBreakAfterMinutes: LABOUR.extraBreakAfterMinutes,
  breakEarliestMinutes: LABOUR.breakEarliestMinutes,
  breakLatestMinutes: LABOUR.breakLatestMinutes,
  restMinutes: 0,
  overlapMinutes: 0,
  extraPositions: 0,
};

const KEYS = Object.keys(DEFAULT_PLANNING_SETTINGS) as (keyof PlanningSettings)[];

/** The copy stored on a plan day; anything unreadable falls back to the default. */
export function settingsFromJson(value: unknown): PlanningSettings {
  const source = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    KEYS.map((key) => {
      const raw = source[key];
      return [key, typeof raw === "number" && Number.isInteger(raw) && raw >= 0 ? raw : DEFAULT_PLANNING_SETTINGS[key]];
    }),
  ) as unknown as PlanningSettings;
}

/** Only the algorithm's values, e.g. from a database row. */
export function pickSettings(row: PlanningSettings): PlanningSettings {
  return Object.fromEntries(KEYS.map((key) => [key, row[key]])) as unknown as PlanningSettings;
}

import type { ShiftPreference } from "@/generated/prisma/enums";
import { LABOUR } from "./limits";

// The settings of the roster maker (docs/tervek/beosztas-keszito.md,
// "Munkajogi keretek", "A beosztás elkészítése").

/** A part of the day, by the start of the shift. */
export type Daypart = ShiftPreference;
export const DAYPARTS = ["MORNING", "DAYTIME", "AFTERNOON", "NIGHT"] as const satisfies readonly Daypart[];

export interface RosterSettings {
  dailyRestMinutes: number;
  frameMonths: number;
  /** Whether the break counts as working time; by the law it does only when the contract says so. */
  breakIsWork: boolean;
  /** The fewest people per weekday (1 is Monday) and part of the day; what is missing is 0. */
  minimums: readonly { weekday: number; daypart: Daypart; people: number }[];
}

export const DEFAULT_ROSTER_SETTINGS: RosterSettings = {
  dailyRestMinutes: LABOUR.dailyRestMinutes,
  frameMonths: 1,
  breakIsWork: true,
  // Two every night, three from Sunday to Monday for the DHL flights.
  minimums: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, daypart: "NIGHT" as const, people: weekday === 7 ? 3 : 2 })),
};

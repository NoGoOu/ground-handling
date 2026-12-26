import { cache } from "react";
import { prisma } from "@/lib/db";
import { BUD_STATION_ID } from "@/lib/stations";
import { DEVIATION_THRESHOLDS, type DeviationThresholds } from "@/lib/turnaround";

// Global settings live in a single row (the thresholds: time rule 5). The
// calculations stay pure: the thresholds are passed in as a parameter.

export const SETTINGS_ID = "global";

export interface Settings {
  deviationThresholds: DeviationThresholds;
  /**
   * A qualification expiring within this many days is "hamarosan lejár"
   * (docs/spec/kepzes.md, "Jogosítás, képzés, képzési rekord").
   */
  expiryWarningDays: number;
  /** A slot warning beyond this many minutes (docs/spec/uzenetek.md, "Slotüzenetek (SAM, SRM)"). */
  slotToleranceMinutes: number;
  /** A deadline of ground equipment within this many days is "hamarosan lejár" (docs/spec/eszkozok.md, "Eszközök"). */
  equipmentWarningDays: number;
  /**
   * The refresh suggested to subscribed roster calendars, in minutes
   * (docs/spec/beosztas.md, "Az ügynök saját beosztása és a naptár").
   */
  calendarRefreshMinutes: number;
}

export const DEFAULT_EXPIRY_WARNING_DAYS = 30;
export const DEFAULT_SLOT_TOLERANCE_MINUTES = 10;
export const DEFAULT_EQUIPMENT_WARNING_DAYS = 30;
export const DEFAULT_CALENDAR_REFRESH_MINUTES = 60;

/**
 * Read once per request; falls back to the defaults while a row is missing.
 * The station's own settings and the company's
 * (docs/tervek/14-tobb-allomas.md); the station is BUD until the station
 * context comes (docs/tervek/14-tobb-allomas.md, step 3).
 */
export const getSettings = cache(async (): Promise<Settings> => {
  const [station, company] = await Promise.all([
    prisma.stationSetting.findUnique({ where: { stationId: BUD_STATION_ID } }),
    prisma.setting.findUnique({ where: { id: SETTINGS_ID } }),
  ]);
  return {
    deviationThresholds: station
      ? { greenMax: station.deviationGreenMaxMinutes, yellowMax: station.deviationYellowMaxMinutes }
      : DEVIATION_THRESHOLDS,
    expiryWarningDays: station?.expiryWarningDays ?? DEFAULT_EXPIRY_WARNING_DAYS,
    slotToleranceMinutes: station?.slotToleranceMinutes ?? DEFAULT_SLOT_TOLERANCE_MINUTES,
    equipmentWarningDays: station?.equipmentWarningDays ?? DEFAULT_EQUIPMENT_WARNING_DAYS,
    calendarRefreshMinutes: company?.calendarRefreshMinutes ?? DEFAULT_CALENDAR_REFRESH_MINUTES,
  };
});

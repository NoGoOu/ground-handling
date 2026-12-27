import { dispatchDayOf } from "./day";
import { DISPATCH } from "./limits";

// When the dispatcher runs on its own (docs/tervek/pi-teszt.md, "Mikor fut").
// Pure; what ran is in the database, so a restart makes up for a missed run.

export interface DispatchState {
  enabled: boolean;
  lastRunAt: Date | null;
  /** The last day with a daily run, "YYYY-MM-DD". */
  lastDay: string | null;
  /** The last good round of the Ikarus refresh; null where there is none. */
  refreshedAt: Date | null;
}

/** The daily run comes first on its day, also when 03:00 was missed. */
export const modeAt = (lastDay: string | null, now: Date) => (lastDay === dispatchDayOf(now) ? ("ROUND" as const) : ("DAILY" as const));

export function isDue({ enabled, lastRunAt, lastDay, refreshedAt }: DispatchState, now: Date): boolean {
  if (!enabled) return false;
  if (!lastRunAt || modeAt(lastDay, now) === "DAILY") return true;
  if (refreshedAt && refreshedAt > lastRunAt) return true;
  return now.getTime() - lastRunAt.getTime() >= DISPATCH.roundMinutes * 60_000;
}

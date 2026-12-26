import { addDays, localDayRange, toLocalDate } from "@/lib/time";
import { planIkarus, type IkarusPlan } from "./convert";
import { HANDLED_AIRLINES, handledLegs } from "./handled";
import { forgetLegsBefore, legsOf, type IkarusLeg, type LegState } from "./merge";

// The continuous Ikarus refresh (docs/spec/jaratrend-import.md, "Folyamatos
// frissítés"): the timing, what of the merged legs is written, and how the
// refresh stands. Pure; fetching is in ./fetch.ts, the folder in ./folder.ts,
// the database in lib/data/ikarus-refresh.ts. The numbers are placeholders.

/** How often the flight list is fetched. */
export const REFRESH_MINUTES = 5;
/** The snapshots older than this are deleted from the refresh's own folder. */
export const KEEP_SNAPSHOT_DAYS = 60;
/** The admin page warns when the last success is older. */
export const REFRESH_WARNING_MINUTES = 30;

/** Flights from this many days back are written; older ones are past. */
export const WRITE_DAYS = 2;
/**
 * Legs are remembered longer than they are written, so a turnaround across the
 * edge (24 hours at most) never falls apart. After a restart the snapshots of
 * these days are read again.
 */
export const STATE_DAYS = 4;

export const stateStart = (now: Date) => localDayRange(addDays(toLocalDate(now), -STATE_DAYS)).start;

/** The turnarounds of the handled airlines to write now; the legs too old to matter are forgotten. */
export function refreshPlan(
  state: LegState,
  now: Date,
  airlines: ReadonlySet<string> = HANDLED_AIRLINES,
): { plan: IkarusPlan; legs: IkarusLeg[]; range: { start: string; end: string } } {
  forgetLegsBefore(state, stateStart(now));
  const { legs } = handledLegs(legsOf(state), airlines);
  const start = addDays(toLocalDate(now), -WRITE_DAYS);
  const end = legs.reduce((last, leg) => {
    const day = toLocalDate(leg.scheduled);
    return day > last ? day : last;
  }, toLocalDate(now));
  const range = { start, end };
  return { plan: planIkarus(legs, range), legs, range };
}

/** How long to wait for the next round, on whole multiples of the period, so that a slow round does not shift the rest. */
export function untilNextRound(now: Date, minutes = REFRESH_MINUTES): number {
  const period = minutes * 60_000;
  return period - (now.getTime() % period);
}

/** Why a round failed; neither the address of the source nor any of its data is ever in it. */
export type RefreshError = "unreachable" | "timeout" | "http" | "json" | "shape" | "folder" | "database";

export interface RefreshStatus {
  startedAt: Date;
  lastSuccessAt: Date | null;
}

/** Fresh, or too old to trust: the last success, before the first one the start, is older than the limit. */
export function isRefreshOld(status: RefreshStatus, now: Date, warningMinutes = REFRESH_WARNING_MINUTES): boolean {
  return now.getTime() - (status.lastSuccessAt ?? status.startedAt).getTime() > warningMinutes * 60_000;
}

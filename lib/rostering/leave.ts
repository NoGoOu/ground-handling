import { daysBetween } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import { generalWorkdays, type CalendarDays } from "./holidays";
import { LABOUR } from "./limits";

// Leave requests and the labour code (docs/tervek/beosztas-keszito.md,
// "Szabadság"): seven workdays a year go when the worker asks. Pure functions.

export interface LeaveItem {
  id: string;
  firstDay: string;
  lastDay: string;
  status: "REQUESTED" | "APPROVED" | "REJECTED";
  /** The local day it was asked on. */
  askedOn: string;
}

/**
 * The requests that are the worker's own right, in the calendar year they
 * start in: asked at least 15 days ahead, at most two of them, seven workdays
 * together. The approved ones count first, then the waiting ones as they were
 * asked. The first three months of employment are an exception the system does
 * not know about.
 */
export function ownRightRequests(requests: readonly LeaveItem[], calendar: CalendarDays): Set<string> {
  const result = new Set<string>();
  const years = new Map<string, { days: number; parts: number }>();
  const rank = (r: LeaveItem) => (r.status === "APPROVED" ? 0 : 1);
  const order = [...requests]
    .filter((r) => r.status !== "REJECTED" && daysBetween(r.askedOn, r.firstDay) >= LABOUR.leaveNoticeDays)
    .sort((a, b) => rank(a) - rank(b) || (a.askedOn < b.askedOn ? -1 : a.askedOn > b.askedOn ? 1 : a.firstDay < b.firstDay ? -1 : 1));
  for (const request of order) {
    const year = request.firstDay.slice(0, 4);
    const used = years.get(year) ?? { days: 0, parts: 0 };
    const days = generalWorkdays(request.firstDay, request.lastDay, calendar);
    if (used.parts >= LABOUR.ownLeaveParts || used.days + days > LABOUR.ownLeaveDays) continue;
    years.set(year, { days: used.days + days, parts: used.parts + 1 });
    result.add(request.id);
  }
  return result;
}

/** The days of some leaves. */
export function daysOfLeaves(leaves: readonly { firstDay: string; lastDay: string }[]): Set<string> {
  const days = new Set<string>();
  for (const { firstDay, lastDay } of leaves) for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) days.add(day);
  return days;
}

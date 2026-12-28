import type { LeaveStatus, Prisma } from "@/generated/prisma/client";
import { countingShifts, loadRosterShifts, publishedDays } from "@/lib/data/roster-maker";
import { loadCalendar } from "@/lib/data/roster-settings";
import { dayText, dayValue } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { ownRightRequests } from "@/lib/rostering/leave";
import { toLocalDate } from "@/lib/time";

// Leave requests (docs/spec/beosztas-keszito.md, "Szabadság").

export interface LeaveView {
  id: string;
  firstDay: string;
  lastDay: string;
  note: string | null;
  status: LeaveStatus;
  createdAt: Date;
  decidedAt: Date | null;
  /** Null while it waits, and when the simulation decided. */
  decidedBy: string | null;
  /** One of the seven days a year the worker chooses. */
  ownRight: boolean;
}

const include = { decidedBy: { select: { name: true } }, user: { select: { id: true, name: true } } } satisfies Prisma.LeaveRequestInclude;
type Row = Prisma.LeaveRequestGetPayload<{ include: typeof include }>;

function toView(row: Row, ownRight: ReadonlySet<string>): LeaveView {
  return {
    id: row.id,
    firstDay: dayText(row.firstDay),
    lastDay: dayText(row.lastDay),
    note: row.note,
    status: row.status,
    createdAt: row.createdAt,
    decidedAt: row.decidedAt,
    decidedBy: row.decidedBy?.name ?? null,
    ownRight: ownRight.has(row.id),
  };
}

/** The requests that are the workers' own right, from all the requests of the people. */
async function ownRight(userIds: readonly string[]): Promise<Set<string>> {
  const [rows, calendar] = await Promise.all([
    prisma.leaveRequest.findMany({ where: { userId: { in: [...userIds] } }, select: { id: true, userId: true, firstDay: true, lastDay: true, status: true, createdAt: true } }),
    loadCalendar(),
  ]);
  const byUser = Map.groupBy(rows, (row) => row.userId);
  return new Set(
    [...byUser.values()].flatMap((own) => [
      ...ownRightRequests(
        own.map((r) => ({ id: r.id, firstDay: dayText(r.firstDay), lastDay: dayText(r.lastDay), status: r.status, askedOn: toLocalDate(r.createdAt) })),
        calendar,
      ),
    ]),
  );
}

/** The agent's own requests that are not over yet. */
export async function listOwnLeave(userId: string, today: string): Promise<LeaveView[]> {
  const [rows, own] = await Promise.all([
    prisma.leaveRequest.findMany({ where: { userId, lastDay: { gte: dayValue(today) } }, include, orderBy: { firstDay: "asc" } }),
    ownRight([userId]),
  ]);
  return rows.map((row) => toView(row, own));
}

/** The request the new one would overlap; null when it was saved. */
export async function requestLeave(userId: string, leave: { firstDay: string; lastDay: string; note: string }): Promise<{ first: string; last: string } | null> {
  return prisma.$transaction(
    async (tx) => {
      const clash = await tx.leaveRequest.findFirst({
        where: { userId, status: { not: "REJECTED" }, firstDay: { lte: dayValue(leave.lastDay) }, lastDay: { gte: dayValue(leave.firstDay) } },
        select: { firstDay: true, lastDay: true },
      });
      if (clash) return { first: dayText(clash.firstDay), last: dayText(clash.lastDay) };
      await tx.leaveRequest.create({ data: { userId, firstDay: dayValue(leave.firstDay), lastDay: dayValue(leave.lastDay), note: leave.note || null } });
      return null;
    },
    { isolationLevel: "Serializable" },
  );
}

/** The agent takes back an own request; false when it is not there or has been decided, which only the planner changes. */
export async function withdrawLeave(id: string, userId: string): Promise<boolean> {
  const { count } = await prisma.leaveRequest.deleteMany({ where: { id, userId, status: "REQUESTED" } });
  return count > 0;
}

export interface PlannerLeave extends LeaveView {
  agent: { id: string; name: string };
  /** The days of it the agent has a shift on; actual on a published day, draft on another. */
  shifts: { day: string; published: boolean }[];
}

/** Every request of the active agents that is not over yet, for the planner. */
export async function listLeaveForPlanner(today: string): Promise<PlannerLeave[]> {
  const rows = await prisma.leaveRequest.findMany({
    where: { lastDay: { gte: dayValue(today) }, user: { active: true, teamId: { not: null } } },
    include,
    orderBy: [{ firstDay: "asc" }, { user: { name: "asc" } }],
  });
  if (rows.length === 0) return [];
  const last = rows.reduce((max, row) => (dayText(row.lastDay) > max ? dayText(row.lastDay) : max), today);
  const [own, stored, published] = await Promise.all([ownRight([...new Set(rows.map((r) => r.userId))]), loadRosterShifts(today, last), publishedDays(today, last)]);
  const shifts = countingShifts(stored, (day) => published.has(day));
  return rows.map((row) => {
    const view = toView(row, own);
    const days = shifts.filter((s) => s.userId === row.userId && s.day >= view.firstDay && s.day <= view.lastDay).map((s) => s.day);
    return { ...view, agent: row.user, shifts: [...new Set(days)].sort().map((day) => ({ day, published: published.has(day) })) };
  });
}

export function countWaitingLeave(today: string): Promise<number> {
  return prisma.leaveRequest.count({ where: { status: "REQUESTED", lastDay: { gte: dayValue(today) }, user: { active: true, teamId: { not: null } } } });
}

/** False when there is no such request. */
export async function decideLeave(id: string, status: "APPROVED" | "REJECTED", decidedById: string): Promise<boolean> {
  const { count } = await prisma.leaveRequest.updateMany({ where: { id }, data: { status, decidedById, decidedAt: new Date() } });
  return count > 0;
}

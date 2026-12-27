import type { Prisma, RosterLayer } from "@/generated/prisma/client";
import { blockOf, type BoardBlock } from "@/lib/board";
import { listPublicationsInRange } from "@/lib/data/publications";
import { prisma } from "@/lib/db";
import { ownRosterDays } from "@/lib/roster";
import { addDays, localDayRange, toLocalDate } from "@/lib/time";

// The roster lives in three layers (docs/spec/beosztas.md, "Beosztás rétegei").
// A shift has no start and end of its own: they come from its segments.

/** The trainings of a segment, by name (docs/tervek/beosztas-keszito.md, "TRN nap a lejáró jogosításhoz"). */
const SEGMENT_TRAININGS = {
  select: { training: { select: { id: true, name: true } } },
  orderBy: { training: { name: "asc" } },
} satisfies Prisma.ShiftSegment$trainingsArgs;

const shiftInclude = {
  user: { select: { id: true, name: true, active: true } },
  segments: { include: { segmentType: true, trainings: SEGMENT_TRAININGS }, orderBy: { start: "asc" } },
} satisfies Prisma.ShiftInclude;

type ShiftWithRelations = Prisma.ShiftGetPayload<{ include: typeof shiftInclude }>;

export interface RosterSegment {
  id: string;
  start: Date;
  end: Date;
  type: { id: string; name: string; code: string; operative: boolean };
  /** The trainings held in it; none for most segments. */
  trainings: { id: string; name: string }[];
  location: string | null;
  description: string | null;
  createBlock: boolean;
  travelBeforeMinutes: number;
  travelAfterMinutes: number;
}

export interface RosterShift {
  id: string;
  layer: RosterLayer;
  publicationId: string | null;
  note: string | null;
  user: { id: string; name: string; active: boolean };
  segments: RosterSegment[];
  /** Earliest segment start and latest segment end. */
  start: Date | null;
  end: Date | null;
  /**
   * The latest change of the shift or any of its segments
   * (docs/spec/beosztas.md, "Az ügynök saját beosztása és a naptár").
   */
  updatedAt: Date;
}

export function toRosterShift(shift: ShiftWithRelations): RosterShift {
  const segments: RosterSegment[] = shift.segments.map((segment) => ({
    id: segment.id,
    start: segment.start,
    end: segment.end,
    type: {
      id: segment.segmentType.id,
      name: segment.segmentType.name,
      code: segment.segmentType.code,
      operative: segment.segmentType.operative,
    },
    trainings: segment.trainings.map((t) => t.training),
    location: segment.location,
    description: segment.description,
    createBlock: segment.createBlock,
    travelBeforeMinutes: segment.travelBeforeMinutes,
    travelAfterMinutes: segment.travelAfterMinutes,
  }));

  return {
    id: shift.id,
    layer: shift.layer,
    publicationId: shift.publicationId,
    note: shift.note,
    user: shift.user,
    segments,
    start: segments[0]?.start ?? null,
    end: segments.reduce<Date | null>((latest, s) => (!latest || s.end > latest ? s.end : latest), null),
    updatedAt: shift.segments.reduce((latest, s) => (s.updatedAt > latest ? s.updatedAt : latest), shift.updatedAt),
  };
}

/** Shifts of one layer with a segment overlapping the given Budapest day. */
export async function listShiftsForDay(localDate: string, layer: RosterLayer): Promise<RosterShift[]> {
  return listShiftsOverlapping(localDayRange(localDate), layer);
}

/** Shifts of one layer with a segment overlapping the window, each with all its segments. */
export async function listShiftsOverlapping({ start, end }: { start: Date; end: Date }, layer: RosterLayer): Promise<RosterShift[]> {
  const shifts = await prisma.shift.findMany({
    where: { layer, segments: { some: { start: { lt: end }, end: { gt: start } } } },
    include: shiftInclude,
    orderBy: [{ user: { name: "asc" } }],
  });
  return shifts.map(toRosterShift);
}

/** Every shift of one agent in one layer, for the overlap check. */
export async function listShiftsOfAgent(userId: string, layer: RosterLayer): Promise<RosterShift[]> {
  const shifts = await prisma.shift.findMany({ where: { userId, layer }, include: shiftInclude });
  return shifts.map(toRosterShift);
}

export async function listSegmentTypes(onlyActive = false) {
  return prisma.segmentType.findMany({
    where: onlyActive ? { active: true } : undefined,
    orderBy: [{ operative: "desc" }, { name: "asc" }],
  });
}

/** Active agents (team members) whose roster the actor may read. */
export async function listRosterAgents(userIds: string[] | null) {
  return prisma.user.findMany({
    where: { active: true, teamId: { not: null }, ...(userIds ? { id: { in: userIds } } : {}) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/**
 * Shifts of a period for the roster table. A shift belongs to the day its first
 * segment starts on, so the query reaches one day back and filters afterwards.
 */
export async function listShiftsInRange({
  startLocalDate,
  days,
  layers,
  userIds,
}: {
  startLocalDate: string;
  days: number;
  layers: RosterLayer[];
  userIds: string[] | null;
}): Promise<RosterShift[]> {
  const from = localDayRange(addDays(startLocalDate, -1)).start;
  const to = localDayRange(addDays(startLocalDate, days - 1)).end;
  const shifts = await prisma.shift.findMany({
    where: {
      layer: { in: layers },
      ...(userIds ? { userId: { in: userIds } } : {}),
      segments: { some: { start: { gte: from, lt: to } } },
    },
    include: shiftInclude,
    orderBy: [{ user: { name: "asc" } }],
  });
  const first = startLocalDate;
  const last = addDays(startLocalDate, days - 1);
  return shifts.map(toRosterShift).filter((shift) => {
    if (!shift.start) return false;
    const day = toLocalDate(shift.start);
    return day >= first && day <= last;
  });
}

/** Every layer of one agent's shifts that start on the given day. */
export async function getCellShifts(userId: string, localDate: string): Promise<RosterShift[]> {
  const { start, end } = localDayRange(localDate);
  const shifts = await prisma.shift.findMany({
    where: { userId, segments: { some: { start: { gte: localDayRange(addDays(localDate, -1)).start, lt: end } } } },
    include: shiftInclude,
  });
  return shifts.map(toRosterShift).filter((shift) => shift.start && shift.start >= start && shift.start < end);
}

/**
 * The agent's own blocks that touch the given Budapest day, travel time
 * included (docs/spec/beosztas.md, "Nem operatív részek blokkja").
 */
export async function listAgentBlocks(userId: string, localDate: string): Promise<BoardBlock[]> {
  const { start, end } = localDayRange(localDate);
  // Travel time is capped far below this margin, so the window cannot be missed.
  const margin = 12 * 60 * 60_000;
  const segments = await prisma.shiftSegment.findMany({
    where: {
      shift: { userId, layer: "ACTUAL" },
      createBlock: true,
      segmentType: { operative: false },
      start: { lt: new Date(end.getTime() + margin) },
      end: { gt: new Date(start.getTime() - margin) },
    },
    include: { segmentType: true },
    orderBy: { start: "asc" },
  });

  return segments
    .map((segment) =>
      blockOf({
        id: segment.id,
        userId,
        start: segment.start,
        end: segment.end,
        typeName: segment.segmentType.name,
        operative: segment.segmentType.operative,
        createBlock: segment.createBlock,
        travelBeforeMinutes: segment.travelBeforeMinutes,
        travelAfterMinutes: segment.travelAfterMinutes,
        location: segment.location,
        description: segment.description,
      }),
    )
    .filter((block) => block.start < end && block.end > start);
}

/**
 * The agent's own roster for some days (docs/spec/beosztas.md, "Az ügynök saját
 * beosztása és a naptár"): the published and the actual layer of the published
 * days, never the draft.
 */
export async function listOwnRoster(userId: string, startLocalDate: string, days: number) {
  const dayList = Array.from({ length: days }, (_, index) => addDays(startLocalDate, index));
  const [shifts, publications] = await Promise.all([
    listShiftsInRange({ startLocalDate, days, layers: ["PUBLISHED", "ACTUAL"], userIds: [userId] }),
    listPublicationsInRange(startLocalDate, dayList[dayList.length - 1]),
  ]);
  return ownRosterDays(
    dayList,
    publications,
    shifts.filter((shift) => shift.layer === "PUBLISHED"),
    shifts.filter((shift) => shift.layer === "ACTUAL"),
  );
}

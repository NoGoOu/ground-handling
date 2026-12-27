import { Prisma } from "@/generated/prisma/client";
import { loadRuleBook, type Db } from "@/lib/data/rule-book";
import { changeSetup, type SetupOutcome } from "@/lib/data/rule-setup";
import { prisma } from "@/lib/db";
import { replaceRow } from "@/lib/rule-sheets/setup";
import { isFor, taskValues } from "@/lib/task-rules/evaluate";
import { sameDraft, type TimelineDraft, type TimelineFrame } from "@/lib/timeline/edit";
import type { FlightCharacter } from "@/lib/task-rules/evaluate";
import type { TemplateParams } from "@/lib/turnaround";

// The timeline of an airline's times (docs/tervek/feladat-idovonal.md,
// "Szerkesztő (a sablon admin felületén)"): what the segment editor opens and saves.

export interface TimelineSetup {
  id: string;
  airline: string;
  airlineName: string;
  taskType: string;
  character: FlightCharacter;
  /** The rule the values come from that the row leaves empty. */
  rule: string;
  frame: TimelineFrame;
  draft: TimelineDraft;
}

/** Null when there is no such row; "noRule" when no active rule makes such a task. */
export async function loadTimelineSetup(id: string, db: Db = prisma): Promise<TimelineSetup | "noRule" | null> {
  const row = await db.airlineTime.findUnique({
    where: { id },
    select: { airlineId: true, taskTypeId: true, character: true, airline: { select: { iataCode: true, name: true, character: true } }, taskType: { select: { code: true } } },
  });
  if (!row) return null;
  const book = await loadRuleBook(db);
  const cargo = row.character === "CARGO" || (row.character === "ANY" && row.airline.character === "CARGO");
  const rules = book.rules.filter((r) => r.active && r.taskTypeId === row.taskTypeId && isFor(r, row.airlineId));
  // The stand and the qualification are the flight's; without a flight the first rule for the row's kind of flights gives the values.
  const rule = rules.find((r) => r.character === "ANY" || (r.character === "CARGO") === cargo) ?? rules[0];
  if (!rule) return "noRule";
  const name = await db.taskRule.findUniqueOrThrow({ where: { id: rule.id }, select: { name: true } });
  // The row's own values over those for any flight, as a task gets them.
  const times = book.times.filter((t) => t.character === "ANY" || t.character === row.character);
  const { parts, params, segments, milestoneSetId } = taskValues(rule, row.airlineId, cargo, times);
  const milestones = book.sets
    .get(milestoneSetId)!
    .milestones.filter((m) => (m.part === "ARRIVAL_PART" ? parts.arrival : parts.departure))
    .map((m) => ({ ...m, id: m.code }));
  return {
    id,
    airline: row.airline.iataCode,
    airlineName: row.airline.name,
    taskType: row.taskType.code,
    character: row.character,
    rule: name.name,
    frame: { parts, milestones },
    draft: { params, segments },
  };
}

class Refused extends Error {
  constructor(readonly reason: "notFound" | "conflict") {
    super(reason);
  }
}

/**
 * Saves what the editor changed on `base`, the draft it opened with; refused
 * when someone has changed that since. An untouched value stays the rule's.
 */
export async function saveTimelineSetup(id: string, base: TimelineDraft, draft: TimelineDraft): Promise<SetupOutcome | "notFound" | "conflict"> {
  try {
    return await changeSetup(
      async ({ setup }, tx) => {
        const now = await loadTimelineSetup(id, tx);
        const row = setup.times.find((time) => time.id === id);
        if (!now || now === "noRule" || !row) throw new Refused("notFound");
        if (!sameDraft(now.draft, base)) throw new Refused("conflict");
        const keys = (Object.keys(draft.params) as (keyof TemplateParams)[]).filter((key) => draft.params[key] !== base.params[key]);
        const after = keys.length === 0 ? setup : replaceRow(setup, "times", row, { ...row, ...Object.fromEntries(keys.map((key) => [key, draft.params[key]])) });
        const segments = !sameDraft({ ...draft, params: base.params }, base);
        return { after, also: segments ? () => writeSegments(tx, id, draft) : undefined };
      },
      { write: true, whole: false },
    );
  } catch (error) {
    if (error instanceof Refused) return error.reason;
    throw error;
  }
}

async function writeSegments(tx: Db, id: string, { segments }: TimelineDraft): Promise<void> {
  await tx.airlineTime.update({ where: { id }, data: { segments: segments.length > 0 ? (segments as unknown as Prisma.InputJsonValue) : Prisma.DbNull } });
}

/** The ready-made segments the editor offers. */
export async function listSegmentElements() {
  return prisma.segmentElement.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true, color: true, order: true } });
}

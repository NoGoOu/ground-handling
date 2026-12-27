import { Prisma } from "@/generated/prisma/client";
import { loadRuleBook, type Db } from "@/lib/data/rule-book";
import { changeSetup, type SetupOutcome } from "@/lib/data/rule-setup";
import { prisma } from "@/lib/db";
import type { Setup } from "@/lib/rule-sheets/columns";
import { replaceRow } from "@/lib/rule-sheets/setup";
import { isFor, taskValues, type FlightCharacter } from "@/lib/task-rules/evaluate";
import { copyTo, knownLinks, sameDraft, type TimelineDraft, type TimelineFrame } from "@/lib/timeline/edit";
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

/** By the id of the airline's times; "noRule" when no active rule makes such a task. */
export async function loadTimelineSetups(db: Db = prisma): Promise<Map<string, TimelineSetup | "noRule">> {
  const rows = await db.airlineTime.findMany({
    select: { id: true, airlineId: true, taskTypeId: true, character: true, airline: { select: { iataCode: true, name: true, character: true } }, taskType: { select: { code: true } } },
    orderBy: [{ airline: { iataCode: "asc" } }, { taskType: { code: "asc" } }, { character: "asc" }],
  });
  const book = await loadRuleBook(db);
  const names = new Map((await db.taskRule.findMany({ select: { id: true, name: true } })).map((r) => [r.id, r.name]));
  return new Map(
    rows.map((row): [string, TimelineSetup | "noRule"] => {
      const cargo = row.character === "CARGO" || (row.character === "ANY" && row.airline.character === "CARGO");
      const rules = book.rules.filter((r) => r.active && r.taskTypeId === row.taskTypeId && isFor(r, row.airlineId));
      // The stand and the qualification are a flight's; without one, the first
      // rule for this kind of flights gives the values.
      const rule = rules.find((r) => r.character === "ANY" || (r.character === "CARGO") === cargo) ?? rules[0];
      if (!rule) return [row.id, "noRule"];
      // The row's own values over those for any flight, as a task gets them.
      const times = book.times.filter((t) => t.character === "ANY" || t.character === row.character);
      const { parts, params, segments, milestoneSetId } = taskValues(rule, row.airlineId, cargo, times);
      const milestones = book.sets
        .get(milestoneSetId)!
        .milestones.filter((m) => (m.part === "ARRIVAL_PART" ? parts.arrival : parts.departure))
        .map((m) => ({ ...m, id: m.code }));
      const frame = { parts, milestones };
      return [
        row.id,
        {
          id: row.id,
          airline: row.airline.iataCode,
          airlineName: row.airline.name,
          taskType: row.taskType.code,
          character: row.character,
          rule: names.get(rule.id)!,
          frame,
          draft: { params, segments: knownLinks(frame, segments) },
        },
      ];
    }),
  );
}

class Refused extends Error {
  constructor(readonly reason: "notFound" | "conflict") {
    super(reason);
  }
}

type Outcome = SetupOutcome | "notFound" | "conflict";

/** The drafts to write by row, made from what is set now; checked and written as one change. */
async function change(edit: (setups: Map<string, TimelineSetup | "noRule">) => Map<string, TimelineDraft>): Promise<Outcome> {
  try {
    return await changeSetup(
      async ({ setup }, tx) => {
        const setups = await loadTimelineSetups(tx);
        const segments = new Map<string, TimelineDraft>();
        let after: Setup = setup;
        for (const [id, draft] of edit(setups)) {
          const { draft: base } = found(setups, id);
          const row = after.times.find((time) => time.id === id)!;
          // An untouched value stays the rule's.
          const keys = (Object.keys(draft.params) as (keyof TemplateParams)[]).filter((key) => draft.params[key] !== base.params[key]);
          if (keys.length > 0) after = replaceRow(after, "times", row, { ...row, ...Object.fromEntries(keys.map((key) => [key, draft.params[key]])) });
          if (!sameDraft({ ...draft, params: base.params }, base)) segments.set(id, draft);
        }
        const write = async () => {
          for (const [id, draft] of segments) await writeSegments(tx, id, draft);
        };
        return { after, also: segments.size > 0 ? write : undefined };
      },
      { write: true, whole: false },
    );
  } catch (error) {
    if (error instanceof Refused) return error.reason;
    throw error;
  }
}

function found(setups: Map<string, TimelineSetup | "noRule">, id: string): TimelineSetup {
  const setup = setups.get(id);
  if (!setup || setup === "noRule") throw new Refused("notFound");
  return setup;
}

/** The setup of a row that is still as the editor has it. */
function unchanged(setups: Map<string, TimelineSetup | "noRule">, id: string, base: TimelineDraft): TimelineSetup {
  const setup = found(setups, id);
  if (!sameDraft(setup.draft, base)) throw new Refused("conflict");
  return setup;
}

/** Saves what the editor changed on `base`; refused when someone has changed that since. */
export async function saveTimelineSetup(id: string, base: TimelineDraft, draft: TimelineDraft): Promise<Outcome> {
  return change((setups) => {
    unchanged(setups, id, base);
    return new Map([[id, draft]]);
  });
}

/** Copies a saved timeline to other airlines' or task types' times. */
export async function copyTimelineSetup(id: string, base: TimelineDraft, targets: readonly string[], withWindows: boolean): Promise<Outcome> {
  return change((setups) => {
    const source = unchanged(setups, id, base);
    return new Map(targets.filter((target) => target !== id).map((target) => [target, copyTo(source, found(setups, target), withWindows)]));
  });
}

async function writeSegments(tx: Db, id: string, { segments }: TimelineDraft): Promise<void> {
  await tx.airlineTime.update({ where: { id }, data: { segments: segments.length > 0 ? (segments as unknown as Prisma.InputJsonValue) : Prisma.DbNull } });
}

/** The ready-made segments the editor offers. */
export async function listSegmentElements() {
  return prisma.segmentElement.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true, color: true, order: true } });
}

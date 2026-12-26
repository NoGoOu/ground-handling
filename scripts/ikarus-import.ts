import "dotenv/config";
import { existsSync, statSync } from "node:fs";
import { createIkarusAirlines, defaultImportUser, ikarusProfileId, removeIkarusData } from "@/lib/data/ikarus";
import { extraFor, importCounts, loadHandles, MARGIN_DAYS, prepareImport } from "@/lib/data/ikarus-import";
import { applyImport, type ImportSummary } from "@/lib/data/imports";
import { prisma } from "@/lib/db";
import { planIkarus } from "@/lib/ikarus/convert";
import { handledLegs } from "@/lib/ikarus/handled";
import { errorCounts, mergeSnapshots } from "@/lib/ikarus/merge";
import { readSnapshotDir } from "@/lib/ikarus/read";
import type { RecordError } from "@/lib/ikarus/snapshot";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { ikarusAllowed } from "@/lib/ops/config";
import { addDays, localDayRange, parseLocalDate, toLocalDate } from "@/lib/time";

// Real flights from the AODB backup into a development or demo instance
// (docs/spec/jaratrend-import.md, "Futtatás"):
//   npx tsx scripts/ikarus-import.ts --dir <mappa> [--from ÉÉÉÉ-HH-NN] [--to ÉÉÉÉ-HH-NN] [--apply] [--user <név>]
//   npx tsx scripts/ikarus-import.ts remove
// Without --apply it is a dry run: the summary, and nothing written. The
// folder stays outside the repository; nothing of it is printed but counts.

const t = messages.ikarus;

function option(name: string): string | null {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? (process.argv[at + 1] ?? null) : null;
}

function day(name: string): string | null {
  const value = option(name);
  if (value === null) return null;
  if (!parseLocalDate(value)) throw new Error(fmt(t.badDate, { option: `--${name}` }));
  return value;
}

async function importBackup() {
  const dir = option("dir");
  if (!dir) throw new Error(t.usage);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(fmt(t.noDir, { dir }));
  const from = day("from");
  const to = day("to");
  if (from && to && from > to) throw new Error(t.badRange);
  const apply = process.argv.includes("--apply");

  const window =
    from && to ? { start: localDayRange(addDays(from, -MARGIN_DAYS)).start, end: localDayRange(addDays(to, MARGIN_DAYS)).end } : undefined;
  const read = readSnapshotDir(dir, window);
  if (read.snapshots.length === 0) throw new Error(t.noSnapshots);
  const times = read.snapshots.map((s) => +s.takenAt);
  const range = { start: from ?? toLocalDate(new Date(Math.min(...times))), end: to ?? toLocalDate(new Date(Math.max(...times))) };

  const merged = mergeSnapshots(read.snapshots);
  const { legs, skipped } = handledLegs(merged.legs, await loadHandles());
  const plan = planIkarus(legs, range);
  let prepared = await prepareImport(plan, legs, range);

  const kinds = { TURNAROUND: 0, ARRIVAL_ONLY: 0, DEPARTURE_ONLY: 0 };
  for (const x of plan.turnarounds) kinds[x.imported.kind]++;
  const arrivals = kinds.TURNAROUND + kinds.ARRIVAL_ONLY;
  const errors = errorCounts(merged.errors);

  let runId: string | null = null;
  let newAirlines = prepared.newAirlineCodes.length;
  if (apply) {
    const user = await defaultImportUser(option("user"));
    if (!user) throw new Error(option("user") ? fmt(t.noUser, { username: option("user")! }) : t.noAdmin);
    newAirlines = await createIkarusAirlines(prepared.newAirlineCodes);
    const profileId = await ikarusProfileId(user.id);
    // Again with the airlines made and the profile there.
    prepared = await prepareImport(plan, legs, range);
    const c = importCounts(prepared);
    const summary: ImportSummary & Record<string, number> = {
      new: c.new,
      changed: c.changed + c.live,
      repaired: c.repaired,
      merged: c.merged,
      unchanged: c.unchanged,
      conflicts: c.conflicts,
      errors: c.errors,
      unpaired: kinds.ARRIVAL_ONLY + kinds.DEPARTURE_ONLY,
      missing: 0,
      filteredRows: skipped,
      totalRows: merged.legs.length,
      snapshots: read.snapshots.length,
    };
    runId = await applyImport({
      userId: user.id,
      diff: prepared.diff,
      profileId,
      fileName: fmt(t.importFile, { count: read.snapshots.length }),
      fileSize: read.bytes,
      period: range,
      summary,
      extra: extraFor(prepared),
    });
  }

  const c = importCounts(prepared);
  const lines = [
    runId ? fmt(t.appliedTitle, { run: runId }) : t.dryRunTitle,
    fmt(t.period, range),
    fmt(t.snapshots, { count: read.snapshots.length, unreadable: read.unreadable.length }),
    fmt(t.records, { occurrences: merged.occurrences, legs: merged.legs.length, duplicates: plan.duplicates }),
    ...(merged.errors.length > 0
      ? [fmt(t.recordErrors, { list: Object.entries(errors).map(([k, n]) => `${t.recordErrorNames[k as RecordError]}: ${n}`).join(", ") })]
      : []),
    fmt(t.skipped, { count: skipped }),
    fmt(t.turnarounds, {
      total: plan.turnarounds.length,
      paired: kinds.TURNAROUND,
      arrivalOnly: kinds.ARRIVAL_ONLY,
      departureOnly: kinds.DEPARTURE_ONLY,
      rate: arrivals === 0 ? 0 : Math.round((kinds.TURNAROUND / arrivals) * 100),
    }),
    fmt(t.unpaired, plan.unpaired),
    fmt(t.flights, c),
    fmt(t.conflicts, { total: c.conflicts, operational: c.operational, merge: c.merge, lostLeg: c.lostLeg }),
    fmt(t.errors, { total: c.errors }),
    fmt(t.newAirlines, { count: newAirlines }),
    ...(runId ? [] : [t.applyHint]),
  ];
  console.log(lines.join("\n"));
}

async function remove() {
  const result = await removeIkarusData();
  if (!result.ok) throw new Error(fmt(t.removeBlocked, { count: result.practicalExams }));
  console.log(fmt(t.removed, { flights: result.flights, airlines: result.airlines, messages: result.messages }));
}

async function main() {
  if (!ikarusAllowed(process.env)) throw new Error(t.refused);
  if (process.argv[2] === "remove") return remove();
  return importBackup();
}

main()
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

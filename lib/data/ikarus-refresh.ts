import { createIkarusAirlines, defaultImportUser, ikarusProfileId } from "@/lib/data/ikarus";
import { extraFor, importCounts, loadHandles, prepareImport } from "@/lib/data/ikarus-import";
import { applyRefresh } from "@/lib/data/imports";
import { prisma } from "@/lib/db";
import type { FolderUsage } from "@/lib/ikarus/folder";
import type { LegState } from "@/lib/ikarus/merge";
import { refreshPlan, type RefreshError } from "@/lib/ikarus/refresh";
import type { DiskUsage } from "@/lib/ops/disk";
import { BUD_STATION_ID } from "@/lib/stations";

// The database side of the continuous Ikarus refresh
// (docs/spec/jaratrend-import.md, "Folyamatos frissítés"), for
// scripts/ikarus-refresh.ts: writing one round, and how the refresh stands, for
// the admin page.

export interface RoundCounts {
  created: number;
  changed: number;
  conflicts: number;
}

/**
 * Writes what the known legs change in the database. The round makes no entry
 * in the import log: it would drown the imports made by hand. Null while there
 * is no admin yet, whose name the import profile needs.
 */
export async function writeRound(state: LegState, now: Date): Promise<RoundCounts | null> {
  const { plan, legs, range } = refreshPlan(state, now, await loadHandles());
  if (!(await ikarusProfileId(null))) {
    const user = await defaultImportUser(null);
    if (!user) return null;
    await ikarusProfileId(user.id);
  }
  let prepared = await prepareImport(plan, legs, range);
  if (prepared.newAirlineCodes.length > 0) {
    await createIkarusAirlines(prepared.newAirlineCodes);
    prepared = await prepareImport(plan, legs, range);
  }
  await applyRefresh({ diff: prepared.diff, profileId: await ikarusProfileId(null), extra: extraFor(prepared) });
  const counts = importCounts(prepared);
  return { created: counts.new, changed: counts.changed + counts.live, conflicts: counts.conflicts };
}

const where = { stationId: BUD_STATION_ID };

export async function markRefreshStarted(startedAt: Date): Promise<void> {
  await prisma.ikarusRefresh.upsert({ where, create: { ...where, startedAt }, update: { startedAt } });
}

export async function markRefreshSuccess(lastSuccessAt: Date, counts: RoundCounts): Promise<void> {
  const data = { lastSuccessAt, ...counts };
  await prisma.ikarusRefresh.upsert({ where, create: { ...where, startedAt: lastSuccessAt, ...data }, update: data });
}

export async function markRefreshError(lastErrorAt: Date, lastError: RefreshError, lastHttpStatus: number | null): Promise<void> {
  const data = { lastErrorAt, lastError, lastHttpStatus };
  await prisma.ikarusRefresh.upsert({ where, create: { ...where, startedAt: lastErrorAt, ...data }, update: data });
}

/** How the snapshot folder stands; what is not known is left as it was. Only where the refresh has run already. */
export async function markSnapshots({ missed, usage, disk }: { missed?: boolean; usage: FolderUsage | null; disk: DiskUsage | null }): Promise<void> {
  await prisma.ikarusRefresh.updateMany({
    where,
    data: {
      snapshotMissed: missed,
      ...(usage && { firstSnapshotAt: usage.first, snapshotCount: usage.count, snapshotBytes: usage.bytes }),
      ...(disk && { diskTotalBytes: disk.totalBytes, diskFreeBytes: disk.freeBytes }),
    },
  });
}

/** Null where the refresh never ran. */
export async function getRefreshStatus() {
  return prisma.ikarusRefresh.findUnique({ where });
}

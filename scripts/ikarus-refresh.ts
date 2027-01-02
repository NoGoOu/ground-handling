import "dotenv/config";
import path from "node:path";
import { markRefreshError, markRefreshStarted, markRefreshSuccess, markSnapshots, writeRound } from "@/lib/data/ikarus-refresh";
import { prisma } from "@/lib/db";
import { fetchSnapshot, sourceUrl } from "@/lib/ikarus/fetch";
import { snapshotName } from "@/lib/ikarus/files";
import { compressClosedDays, measureFolder, openFolder, saveSnapshot, type FolderUsage } from "@/lib/ikarus/folder";
import { foldSnapshot, type LegState } from "@/lib/ikarus/merge";
import { eachSnapshot } from "@/lib/ikarus/read";
import { COMPRESS_SECONDS, REFRESH_MINUTES, stateStart, untilNextRound, type RefreshError } from "@/lib/ikarus/refresh";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { ikarusAllowed } from "@/lib/ops/config";
import { diskOf } from "@/lib/ops/disk";
import { formatDateTime } from "@/lib/time";

// The continuous Ikarus refresh (docs/spec/jaratrend-import.md, "Folyamatos
// frissítés"), a process of its own beside the app:
//   npx tsx scripts/ikarus-refresh.ts [--once | --wait]
// The address of the source (IKARUS_URL) and the folder of the snapshots
// (IKARUS_DIR, outside the repository) come from .env. Every few minutes it
// fetches the flight list, keeps it as a snapshot and writes what changed;
// between two rounds it compresses the snapshots of the closed days. The log has counts and kinds of errors only. With --wait (its own container,
// docker-compose.local.yml) a missing address is no error: it only makes the
// folder, and waits to be started again with the address.

const t = messages.ikarus.refresh;
const REPOSITORY = path.resolve(import.meta.dirname, "..");

const log = (text: string) => console.log(`${formatDateTime(new Date())}  ${text}`);

function settings(wait: boolean): { url: URL | null; dir: string } {
  if (!ikarusAllowed(process.env)) throw new Error(messages.ikarus.refused);
  const url = sourceUrl(process.env.IKARUS_URL);
  // A mistyped address is an error in any case.
  if (!url && !(wait && !process.env.IKARUS_URL?.trim())) throw new Error(t.noUrl);
  const dir = process.env.IKARUS_DIR?.trim();
  if (!dir) throw new Error(t.noDir);
  const opened = openFolder(dir, REPOSITORY);
  if (opened !== "ok") throw new Error(t[opened]);
  return { url, dir };
}

/** The legs as the kept snapshots left them, so a restart goes on where it stopped. */
function readBack(dir: string, now: Date): LegState {
  const state: LegState = new Map();
  let count = 0;
  for (const { parsed } of eachSnapshot(dir, { start: stateStart(now), end: now })) {
    if (!parsed.ok) continue;
    foldSnapshot(state, parsed.snapshot);
    count++;
  }
  log(fmt(t.readBack, { count, legs: state.size }));
  return state;
}

async function failed(error: RefreshError, status: number | null = null): Promise<false> {
  log(fmt(t.failed, { error: fmt(t.errors[error], { status: status ?? "" }) }));
  // With the database away the state cannot be kept either; the log has it.
  await markRefreshError(new Date(), error, status).catch(() => undefined);
  return false;
}

/** The snapshots kept, counted once a day, with each new one added; null until the first count. */
let usage: FolderUsage | null = null;

/** Keeps the snapshot; when it cannot (the disk is full), the round goes on without it. */
async function keep(dir: string, takenAt: Date, text: string): Promise<void> {
  let missed = false;
  try {
    const bytes = saveSnapshot(dir, takenAt, text);
    if (usage && bytes > 0) usage = { first: usage.first ?? takenAt, count: usage.count + 1, bytes: usage.bytes + bytes };
  } catch {
    missed = true;
    log(t.notKept);
    await markRefreshError(new Date(), "folder", null).catch(() => undefined);
  }
  await markSnapshots({ missed, usage, disk: await diskOf(dir) }).catch(() => undefined);
}

/** Counts the folder again, for the admin page; what was deleted by hand is then gone from the count too. */
async function measure(dir: string, stopping: () => boolean): Promise<void> {
  try {
    usage = (await measureFolder(dir, stopping)) ?? usage;
  } catch {
    log(t.folderUnreadable);
  }
  await markSnapshots({ usage, disk: await diskOf(dir) }).catch(() => undefined);
}

/** One round; a failure is noted, and the next round tries again. */
async function round(url: URL, dir: string, state: LegState): Promise<boolean> {
  // The snapshot's name holds minutes, so the time in memory does too.
  const takenAt = new Date(Math.floor(Date.now() / 60_000) * 60_000);
  const fetched = await fetchSnapshot(url, takenAt);
  if (!fetched.ok) return failed(fetched.error, fetched.status);
  await keep(dir, takenAt, fetched.text);
  foldSnapshot(state, fetched.snapshot);
  try {
    const counts = await writeRound(state, takenAt);
    if (!counts) {
      log(t.noAdmin);
      return true;
    }
    await markRefreshSuccess(new Date(), counts);
    log(fmt(t.done, { ...counts }));
    return true;
  } catch {
    // The error's text may quote flights or the database's address.
    return failed("database");
  }
}

/** Compresses what the closed days left; true when there is nothing more to do today. */
async function compress(dir: string, stopping: () => boolean): Promise<boolean> {
  const end = Date.now() + COMPRESS_SECONDS * 1000;
  try {
    const { compressed, failed: left, finished } = await compressClosedDays(dir, new Date(), () => stopping() || Date.now() > end);
    if (compressed > 0) log(fmt(t.compressed, { count: compressed }));
    if (left > 0) log(fmt(t.notCompressed, { count: left }));
    return finished;
  } catch {
    log(t.folderUnreadable);
    return false;
  }
}

async function main() {
  const { url, dir } = settings(process.argv.includes("--wait"));
  const once = process.argv.includes("--once");
  let stopping = false;
  let wake = () => {};
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      stopping = true;
      wake();
    });
  }

  if (!url) {
    log(t.waiting);
    await measure(dir, () => stopping);
    if (stopping) return;
    // Something must keep the process alive until it is stopped.
    const alive = setInterval(() => {}, 60 * 60_000);
    await new Promise<void>((resolve) => (wake = resolve));
    clearInterval(alive);
    return;
  }

  const state = readBack(dir, new Date());
  if (!once) log(fmt(t.started, { minutes: REFRESH_MINUTES }));
  let marked = false;
  let compressedOn = "";
  while (!stopping) {
    // The database may still be starting; the mark is tried again each round.
    marked ||= await markRefreshStarted(new Date()).then(() => true, () => false);
    const ok = await round(url, dir, state);
    // Once a day is enough: only the change of the day makes more to compress.
    const today = snapshotName(new Date()).folder;
    if (compressedOn !== today) {
      if (await compress(dir, () => stopping)) compressedOn = today;
      if (!usage || compressedOn === today) await measure(dir, () => stopping);
    }
    if (once) {
      if (!ok) process.exitCode = 1;
      return;
    }
    if (stopping) break;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, untilNextRound(new Date()));
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
  log(t.stopped);
}

main()
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

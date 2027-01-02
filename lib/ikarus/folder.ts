import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { compressedName, isCompressed, snapshotFiles, snapshotName, snapshotTime } from "./files";
import { dayFoldersOf } from "./read";

// The refresh's own snapshot folder (docs/spec/jaratrend-import.md, "Folyamatos
// frissítés"), in the form of the backup (same file, "A mentés formátuma"). It
// is marked as the refresh's own, because its files are compressed: a backup
// made by something else is never taken over. No snapshot is ever deleted from
// it, only the original of a compressed one, once that reads back the same.

const MARKER = ".ikarus-frissites";

export function isInside(dir: string, root: string): boolean {
  const relative = path.relative(root, dir);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/** Makes the folder, or takes one made before; refuses one inside the repository or with something else in it. */
export function openFolder(dir: string, repository: string): "ok" | "insideRepo" | "notOwn" {
  if (isInside(path.resolve(dir), repository)) return "insideRepo";
  if (existsSync(dir)) {
    if (!statSync(dir).isDirectory()) return "notOwn";
    if (!existsSync(path.join(dir, MARKER)) && readdirSync(dir).length > 0) return "notOwn";
  }
  mkdirSync(dir, { recursive: true });
  // Only once: with the disk full, a restart must not fail on it.
  if (!existsSync(path.join(dir, MARKER))) writeFileSync(path.join(dir, MARKER), "");
  return "ok";
}

/** Written under another name first, so that a half-written file is never read; nothing is left of it when the disk is full. */
function writeWhole(target: string, content: string | Buffer, check: (written: Buffer) => boolean = () => true): boolean {
  const temporary = `${target}.tmp`;
  try {
    const file = openSync(temporary, "w");
    try {
      writeFileSync(file, content);
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    if (!check(readFileSync(temporary))) return false;
    renameSync(temporary, target);
    return true;
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** Keeps a snapshot under its day and minute (UTC). One kept for the same minute before (the refresh was started again) stays. The bytes written. */
export function saveSnapshot(dir: string, takenAt: Date, text: string): number {
  const { folder, file } = snapshotName(takenAt);
  const target = path.join(dir, folder, file);
  if (existsSync(target) || existsSync(compressedName(target))) return 0;
  mkdirSync(path.join(dir, folder), { recursive: true });
  const content = Buffer.from(text, "utf8");
  writeWhole(target, content);
  return content.length;
}

/** The snapshots kept in the folder: the first one's time, how many, and their size on the disk. */
export interface FolderUsage {
  first: Date | null;
  count: number;
  bytes: number;
}

/** Counts the folder, day by day; null when it was told to stop before the end. */
export async function measureFolder(dir: string, stop: () => boolean = () => false): Promise<FolderUsage | null> {
  const usage: FolderUsage = { first: null, count: 0, bytes: 0 };
  const files = snapshotFiles(dayFoldersOf(dir));
  // Some at a time: a year of them is a hundred thousand.
  for (let at = 0; at < files.length; at += 200) {
    if (stop()) return null;
    const sizes = await Promise.all(files.slice(at, at + 200).map((file) => stat(path.join(dir, file.folder, file.file)).then((info) => info.size)));
    usage.bytes += sizes.reduce((sum, size) => sum + size, 0);
  }
  return { ...usage, first: files[0]?.takenAt ?? null, count: files.length };
}

const holds = (compressed: Buffer, original: Buffer): boolean => {
  try {
    return gunzipSync(compressed).equals(original);
  } catch {
    return false;
  }
};

/** Compresses one snapshot; the original goes only when the compressed file, read back, is the same. */
function compressSnapshot(file: string): boolean {
  const original = readFileSync(file);
  const target = compressedName(file);
  // Left from a stop between the last two steps, or not the same: then both stay.
  const kept = existsSync(target)
    ? holds(readFileSync(target), original)
    : writeWhole(target, gzipSync(original), (written) => holds(written, original));
  if (kept) unlinkSync(file);
  return kept;
}

/**
 * Compresses the plain snapshots of the closed days (UTC), one by one, until
 * it is told to stop. One that fails keeps its original and is counted; the
 * next call tries it again.
 */
export async function compressClosedDays(
  dir: string,
  now: Date,
  stop: () => boolean = () => false,
): Promise<{ compressed: number; failed: number; finished: boolean }> {
  const today = snapshotName(now).folder;
  const counts = { compressed: 0, failed: 0 };
  for (const folder of dayFoldersOf(dir)) {
    if (folder.name >= today) continue;
    for (const file of folder.files) {
      if (!snapshotTime(file) || isCompressed(file)) continue;
      if (stop()) return { ...counts, finished: false };
      try {
        if (compressSnapshot(path.join(dir, folder.name, file))) counts.compressed++;
        else counts.failed++;
      } catch {
        counts.failed++;
      }
      // Between two files the signals of a stop get through.
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  return { ...counts, finished: true };
}

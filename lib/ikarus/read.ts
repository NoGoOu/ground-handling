import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isDayFolder, snapshotFiles, type SnapshotFile } from "./files";
import { parseSnapshot, type Snapshot, type SnapshotError } from "./snapshot";

// Reading the backup folder from disk, for the scripts (the folder is given on
// the command line and stays outside the repository).

/** The snapshots of the folder one by one in time order, so a long backup need not fit in memory. */
export function* eachSnapshot(
  dir: string,
  window?: { start: Date; end: Date },
): Generator<{ file: SnapshotFile; bytes: number; parsed: ReturnType<typeof parseSnapshot> }> {
  const folders = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isDayFolder(entry.name))
    .map((entry) => ({ name: entry.name, files: readdirSync(path.join(dir, entry.name)) }));
  for (const file of snapshotFiles(folders, window)) {
    const content = readFileSync(path.join(dir, file.folder, file.file));
    yield { file, bytes: content.length, parsed: parseSnapshot(content.toString("utf8"), file.takenAt) };
  }
}

export interface ReadResult {
  snapshots: Snapshot[];
  /** Files that are not a snapshot after all; only the name and the reason. */
  unreadable: { file: SnapshotFile; error: SnapshotError }[];
  /** The size of the files read, in bytes. */
  bytes: number;
}

export function readSnapshotDir(dir: string, window?: { start: Date; end: Date }): ReadResult {
  const snapshots: Snapshot[] = [];
  const unreadable: ReadResult["unreadable"] = [];
  let bytes = 0;
  for (const { file, bytes: size, parsed } of eachSnapshot(dir, window)) {
    bytes += size;
    if (parsed.ok) snapshots.push(parsed.snapshot);
    else unreadable.push({ file, error: parsed.error });
  }
  return { snapshots, unreadable, bytes };
}

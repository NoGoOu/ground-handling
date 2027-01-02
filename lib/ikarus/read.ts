import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { compressedName, isCompressed, isDayFolder, snapshotFiles, type SnapshotFile, type SnapshotWindow } from "./files";
import { parseSnapshot, type Snapshot } from "./snapshot";

// Reading the backup folder, or the refresh's own one, from disk, for the
// scripts (the folder is given on the command line and stays outside the
// repository). Plain and compressed files read alike.

export const dayFoldersOf = (dir: string): { name: string; files: string[] }[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isDayFolder(entry.name))
    .map((entry) => ({ name: entry.name, files: readdirSync(path.join(dir, entry.name)) }));

/** The file as it is now: the refresh may have compressed it since the folder was listed. */
function contentOf(file: string): { content: Buffer; compressed: boolean } {
  try {
    return { content: readFileSync(file), compressed: isCompressed(file) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT" || isCompressed(file)) throw error;
    return { content: readFileSync(compressedName(file)), compressed: true };
  }
}

function parse(content: Buffer, compressed: boolean, takenAt: Date): ReturnType<typeof parseSnapshot> {
  let text: string;
  try {
    text = (compressed ? gunzipSync(content) : content).toString("utf8");
  } catch {
    // A damaged compressed file is an unreadable one, like a damaged plain one.
    return { ok: false, error: "json" };
  }
  return parseSnapshot(text, takenAt);
}

/** The snapshots of the folder one by one in time order, so a long backup need not fit in memory. */
export function* eachSnapshot(
  dir: string,
  window?: SnapshotWindow,
): Generator<{ file: SnapshotFile; bytes: number; parsed: ReturnType<typeof parseSnapshot> }> {
  for (const file of snapshotFiles(dayFoldersOf(dir), window)) {
    const { content, compressed } = contentOf(path.join(dir, file.folder, file.file));
    yield { file, bytes: content.length, parsed: parse(content, compressed, file.takenAt) };
  }
}

/** What has been read so far. */
export interface ReadSoFar {
  count: number;
  /** Files that are not a snapshot after all. */
  unreadable: number;
  /** The size of the files on the disk, in bytes. */
  bytes: number;
  /** When the first and the last snapshot was taken. */
  first: Date | null;
  last: Date | null;
}

/** The readable snapshots one by one; `read` is complete once they were all taken. */
export function readSnapshots(dir: string, window?: SnapshotWindow): { snapshots: Iterable<Snapshot>; read: ReadSoFar } {
  const read: ReadSoFar = { count: 0, unreadable: 0, bytes: 0, first: null, last: null };
  function* snapshots() {
    for (const { file, bytes, parsed } of eachSnapshot(dir, window)) {
      read.bytes += bytes;
      if (!parsed.ok) {
        read.unreadable++;
        continue;
      }
      read.count++;
      read.first ??= file.takenAt;
      read.last = file.takenAt;
      yield parsed.snapshot;
    }
  }
  return { snapshots: snapshots(), read };
}

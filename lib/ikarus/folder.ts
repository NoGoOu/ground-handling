import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDayFolder, snapshotName, snapshotTime } from "./files";

// The refresh's own snapshot folder (docs/tervek/pi-teszt.md, "Folyamatos
// frissítés"), in the form of the backup (docs/spec/jaratrend-import.md, "A
// mentés formátuma"). It is marked as the refresh's own, because old snapshots
// are deleted from it: a backup made by something else is never taken over.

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
  writeFileSync(path.join(dir, MARKER), "");
  return "ok";
}

/** Writes a snapshot under its day and minute (UTC); under another name first, so that a half-written one is never read. */
export function saveSnapshot(dir: string, takenAt: Date, text: string): void {
  const { folder, file } = snapshotName(takenAt);
  mkdirSync(path.join(dir, folder), { recursive: true });
  const target = path.join(dir, folder, file);
  writeFileSync(`${target}.tmp`, text);
  renameSync(`${target}.tmp`, target);
}

/** Deletes the snapshots taken before the given time, and the day folders left empty; nothing else. */
export function deleteSnapshotsBefore(dir: string, before: Date): number {
  let deleted = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !isDayFolder(entry.name)) continue;
    const folder = path.join(dir, entry.name);
    for (const file of readdirSync(folder)) {
      const takenAt = snapshotTime(file);
      if (!takenAt || takenAt >= before) continue;
      unlinkSync(path.join(folder, file));
      deleted++;
    }
    if (readdirSync(folder).length === 0) rmdirSync(folder);
  }
  return deleted;
}

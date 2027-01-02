import { addDays, localDayRange } from "@/lib/time";

// The files of the backup (docs/spec/jaratrend-import.md, "A mentés
// formátuma"): day folders "YYYY-MM-DD", in them one file every half hour,
// "aodb_YYYYMMDD_hhmmZ.json" (UTC); in the refresh's own folder those of the
// closed days are compressed, with ".gz" after the name. There are gaps (machine off, network error,
// a missing day); anything else in the folder is left alone. Pure: the listing
// comes from ./read.ts.

const DAY_FOLDER = /^\d{4}-\d{2}-\d{2}$/;
const SNAPSHOT_FILE = /^aodb_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})Z\.json(\.gz)?$/;
const GZ = ".gz";

/** The days around a period read too, so turnarounds across its edges pair and departures still in the window count. */
export const MARGIN_DAYS = 2;

/** When the snapshots were taken (start ≤ t < end); an end left out is open. */
export interface SnapshotWindow {
  start?: Date;
  end?: Date;
}

/** The snapshots to read for the days from–to, with the margin; a day left out leaves that end open. */
export function windowAround(from: string | null, to: string | null): SnapshotWindow {
  return {
    start: from ? localDayRange(addDays(from, -MARGIN_DAYS)).start : undefined,
    end: to ? localDayRange(addDays(to, MARGIN_DAYS)).end : undefined,
  };
}

export interface SnapshotFile {
  folder: string;
  file: string;
  takenAt: Date;
}

/** When a snapshot was taken, from its file name; null when the name is not one. */
export function snapshotTime(file: string): Date | null {
  const match = file.match(SNAPSHOT_FILE);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
  if (hour > 23 || minute > 59) return null;
  const instant = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return instant.getUTCDate() === day && instant.getUTCMonth() === month - 1 ? instant : null;
}

export const isDayFolder = (name: string) => DAY_FOLDER.test(name);

export const isCompressed = (file: string) => file.endsWith(GZ);
export const compressedName = (file: string) => `${file}${GZ}`;

/**
 * The snapshot files of the day folders, by the time they were taken; only
 * those taken in the window, when one is given (start ≤ t < end). The file
 * name gives the time, so a file in the wrong folder still counts. Files with
 * another name are ignored, and so is a second file of the same minute; of a
 * plain and a compressed one the plain counts, the original.
 */
export function snapshotFiles(
  folders: readonly { name: string; files: readonly string[] }[],
  window: SnapshotWindow = {},
): SnapshotFile[] {
  const byTime = new Map<number, SnapshotFile>();
  for (const folder of folders) {
    if (!isDayFolder(folder.name)) continue;
    for (const file of folder.files) {
      const takenAt = snapshotTime(file);
      if (!takenAt || (window.start && takenAt < window.start) || (window.end && takenAt >= window.end)) continue;
      const earlier = byTime.get(takenAt.getTime());
      if (!earlier || (isCompressed(earlier.file) && !isCompressed(file))) byTime.set(takenAt.getTime(), { folder: folder.name, file, takenAt });
    }
  }
  return [...byTime.values()].sort((a, b) => +a.takenAt - +b.takenAt);
}

/** The day folder and the file name of a snapshot; the name holds the time to the minute. */
export function snapshotName(takenAt: Date): { folder: string; file: string } {
  const [day, time] = takenAt.toISOString().split("T");
  return { folder: day, file: `aodb_${day.replaceAll("-", "")}_${time.slice(0, 5).replace(":", "")}Z.json` };
}

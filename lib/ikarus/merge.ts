import { readRecord, type Direction, type RecordError, type Snapshot, type SnapshotRecord } from "./snapshot";

// Merging the snapshots (docs/spec/jaratrend-import.md, "Összefésülés"). A
// flight is in many snapshots in a row; per record (direction + AODB id) the
// last snapshot it was in gives the values. An actual time, a registration and
// a stand, once given, stay even when a later snapshot has them empty or the
// flight leaves the window. The snapshots fold one by one, in time order, so
// the continuous refresh gets what reading them all at once gives.

export interface IkarusLeg extends SnapshotRecord {
  direction: Direction;
  /** The first and the last snapshot it was in. */
  firstSeen: Date;
  lastSeen: Date;
  /** The snapshot that first gave the present estimate; null without one. */
  estimatedSince: Date | null;
}

export interface MergeError {
  direction: Direction;
  /** Null when the id itself is unreadable. */
  aodbId: number | null;
  error: RecordError;
  snapshot: Date;
}

export interface MergeResult {
  /** By direction, then scheduled time. */
  legs: IkarusLeg[];
  errors: MergeError[];
  /** Records read, counted once per snapshot. */
  occurrences: number;
}

const legKey = (direction: Direction, aodbId: number) => `${direction}|${aodbId}`;

/** The legs known so far, by direction and AODB id. */
export type LegState = Map<string, IkarusLeg>;

/** One more snapshot, not older than the ones before it, onto the legs known so far. */
export function foldSnapshot(legs: LegState, snapshot: Snapshot): { errors: MergeError[]; occurrences: number } {
  const errors: MergeError[] = [];
  let occurrences = 0;
  const lists: [Direction, readonly unknown[]][] = [
    ["ARRIVAL", snapshot.arrivals],
    ["DEPARTURE", snapshot.departures],
  ];
  for (const [direction, records] of lists) {
    for (const raw of records) {
      occurrences++;
      const read = readRecord(raw, direction);
      if (!read.ok) {
        errors.push({ direction, aodbId: read.aodbId, error: read.error, snapshot: snapshot.takenAt });
        continue;
      }
      const { record } = read;
      for (const error of read.errors) errors.push({ direction, aodbId: record.aodbId, error, snapshot: snapshot.takenAt });
      const key = legKey(direction, record.aodbId);
      const earlier = legs.get(key);
      const sameEstimate = !!record.estimated && +record.estimated === (earlier?.estimated ? +earlier.estimated : null);
      legs.set(key, {
        ...record,
        direction,
        actual: record.actual ?? earlier?.actual ?? null,
        registration: record.registration ?? earlier?.registration ?? null,
        stand: record.stand ?? earlier?.stand ?? null,
        firstSeen: earlier?.firstSeen ?? snapshot.takenAt,
        lastSeen: snapshot.takenAt,
        estimatedSince: !record.estimated ? null : sameEstimate ? earlier!.estimatedSince : snapshot.takenAt,
      });
    }
  }
  return { errors, occurrences };
}

/** The legs by direction, then scheduled time. */
export function legsOf(state: LegState): IkarusLeg[] {
  return [...state.values()].sort(
    (a, b) => a.direction.localeCompare(b.direction) || +a.scheduled - +b.scheduled || a.aodbId - b.aodbId,
  );
}

/** Forgets the legs scheduled before the given time. */
export function forgetLegsBefore(state: LegState, time: Date): void {
  for (const [key, leg] of state) if (leg.scheduled < time) state.delete(key);
}

/** Every snapshot folded; they come in time order, one by one from the disk, as a long backup need not fit in memory. */
export function mergeInOrder(snapshots: Iterable<Snapshot>): MergeResult {
  const state: LegState = new Map();
  const errors: MergeError[] = [];
  let occurrences = 0;
  for (const snapshot of snapshots) {
    const folded = foldSnapshot(state, snapshot);
    errors.push(...folded.errors);
    occurrences += folded.occurrences;
  }
  return { legs: legsOf(state), errors, occurrences };
}

/** The same for snapshots at hand, in any order. */
export const mergeSnapshots = (snapshots: readonly Snapshot[]): MergeResult =>
  mergeInOrder([...snapshots].sort((a, b) => +a.takenAt - +b.takenAt));

/** How many errors there were of each kind. */
export function errorCounts(errors: readonly MergeError[]): Partial<Record<RecordError, number>> {
  const counts: Partial<Record<RecordError, number>> = {};
  for (const { error } of errors) counts[error] = (counts[error] ?? 0) + 1;
  return counts;
}

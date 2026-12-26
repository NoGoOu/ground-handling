import type { Evaluation, NeededTask } from "./evaluate";

// What a new evaluation of the rules changes on the tasks a flight has
// (docs/tervek/feladat-szabalyok.md, "Kiértékelés": "Újraértékelés", "Ha egy task
// már nem kell"). Pure. No task is ever deleted.

export type TaskNeed = "NEEDED" | "SURPLUS" | "NOT_NEEDED";

export interface ExistingTask {
  id: string;
  taskTypeId: string;
  number: number;
  isPrimary: boolean;
  need: TaskNeed;
  /** Recorded on, or past the planned status: it keeps its template and rule. */
  started: boolean;
  /** Somebody works on it, assigned by hand. */
  assigned: boolean;
}

export interface TaskChange {
  id: string;
  need: TaskNeed;
  isPrimary: boolean;
  /** The rule gives its template anew; null when the task keeps what it has. */
  values: NeededTask | null;
}

export interface Reconciliation {
  create: { needed: NeededTask; isPrimary: boolean }[];
  /** Every task the flight has, with what it should be. */
  tasks: TaskChange[];
}

const keyOf = (task: { taskTypeId: string; number: number }) => `${task.taskTypeId}|${task.number}`;

/** The task the flight has for the evaluation's primary one; null when there is none yet. */
export function primaryOf<T extends ExistingTask>(existing: readonly T[], evaluation: Evaluation): T | null {
  const kept = existing.find((task) => task.isPrimary && task.started);
  if (kept) return kept;
  const primary = evaluation.tasks.find((task) => task.isPrimary);
  return (primary && existing.find((task) => keyOf(task) === keyOf(primary))) ?? null;
}

export function reconcile(existing: readonly ExistingTask[], evaluation: Evaluation): Reconciliation {
  const needed = new Map(evaluation.tasks.map((task) => [keyOf(task), task]));
  // The records of a started primary task are the flight's ATA and ATD
  // (docs/spec/jaratok.md, "Feladattípusok"), so it stays the primary one.
  const kept = existing.find((task) => task.isPrimary && task.started);

  const tasks: TaskChange[] = existing.map((task) => {
    const want = needed.get(keyOf(task));
    const need: TaskNeed = want ? "NEEDED" : task.started || task.assigned ? "SURPLUS" : "NOT_NEEDED";
    return { id: task.id, need, isPrimary: kept ? task === kept : (want?.isPrimary ?? false), values: want && !task.started ? want : null };
  });
  const have = new Set(existing.map(keyOf));
  const create = evaluation.tasks.filter((task) => !have.has(keyOf(task))).map((task) => ({ needed: task, isPrimary: !kept && task.isPrimary }));

  // Nothing is needed any more: of the tasks that stay the primary one goes on
  // as it was, or the first takes its place.
  if (tasks.length > 0 && ![...tasks, ...create].some((task) => task.isPrimary)) {
    const shown = tasks.filter((task) => task.need !== "NOT_NEEDED");
    const was = existing.find((task) => task.isPrimary)?.id;
    const pool = shown.length > 0 ? shown : tasks;
    (pool.find((task) => task.id === was) ?? pool[0]).isPrimary = true;
  }
  return { create, tasks };
}

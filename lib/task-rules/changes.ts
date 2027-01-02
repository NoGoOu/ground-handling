import type { TaskNeed } from "./reconcile";

// What a re-evaluation changed on the tasks of some flights, in counts only
// (docs/tervek/szerver.md, "A mintanap"). Pure.

export interface TaskState {
  id: string;
  need: TaskNeed;
  isPrimary: boolean;
  ruleId: string | null;
  templateId: string;
}

export interface ChangeCounts {
  created: number;
  /** Still needed, with another rule, template or primary mark. */
  changed: number;
  /** Needed again. */
  restored: number;
  /** Not needed, and nobody had it: it does not show any more. */
  notNeeded: number;
  /** Not needed, but somebody had it: it stays, marked. */
  surplus: number;
}

export const noChanges = (): ChangeCounts => ({ created: 0, changed: 0, restored: 0, notNeeded: 0, surplus: 0 });

export function countChanges(before: readonly TaskState[], after: readonly TaskState[]): ChangeCounts {
  const counts = noChanges();
  const old = new Map(before.map((task) => [task.id, task]));
  for (const task of after) {
    const was = old.get(task.id);
    if (!was) counts.created++;
    else if (was.need !== task.need) counts[task.need === "NEEDED" ? "restored" : task.need === "SURPLUS" ? "surplus" : "notNeeded"]++;
    else if (was.isPrimary !== task.isPrimary || was.ruleId !== task.ruleId || was.templateId !== task.templateId) counts.changed++;
  }
  return counts;
}

export function addChanges(a: ChangeCounts, b: ChangeCounts): ChangeCounts {
  return {
    created: a.created + b.created,
    changed: a.changed + b.changed,
    restored: a.restored + b.restored,
    notNeeded: a.notNeeded + b.notNeeded,
    surplus: a.surplus + b.surplus,
  };
}

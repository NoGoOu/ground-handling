import type { TaskStatus } from "@/generated/prisma/enums";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import type { Lateness } from "@/lib/flight";
import { formatDayShort, formatTime, toLocalDate } from "@/lib/time";
import type { DeviationLevel, FlightKind, TurnaroundType } from "@/lib/turnaround";

const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const statusStyle: Record<TaskStatus, string> = {
  PLANNED: "bg-neutral-100 text-neutral-700",
  IN_PROGRESS: "bg-sky-100 text-sky-800",
  COMPLETED: "bg-emerald-100 text-emerald-800",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <span className={`${base} ${statusStyle[status]}`}>{messages.status[status]}</span>;
}

/**
 * Quick or long turnaround; a one-sided flight (time rule 11) shows its kind
 * instead, a task without a part of the flight (docs/spec/jaratok.md,
 * "Feladattípusok") that it has nothing to do.
 */
export function TypeBadge({ type, kind }: { type: TurnaroundType | null; kind: FlightKind | null }) {
  if (!kind) return <span className={`${base} bg-neutral-100 text-neutral-600`}>{messages.flightKind.NONE}</span>;
  if (!type) return <span className={`${base} bg-teal-100 text-teal-800`}>{messages.flightKind[kind]}</span>;
  const style = type === "QUICK" ? "bg-amber-100 text-amber-800" : "bg-indigo-100 text-indigo-800";
  return <span className={`${base} ${style}`}>{messages.turnaroundType[type]}</span>;
}

const deviationStyle: Record<DeviationLevel, string> = {
  green: "bg-emerald-100 text-emerald-800",
  yellow: "bg-yellow-100 text-yellow-900",
  red: "bg-red-100 text-red-800",
};

export function DeviationBadge({ minutes, level }: { minutes: number; level: DeviationLevel }) {
  const sign = minutes > 0 ? "+" : "";
  return (
    <span className={`${base} ${deviationStyle[level]}`}>
      {fmt(messages.times.minutes, { minutes: `${sign}${minutes}` })}
    </span>
  );
}

export function DelayBadge({ minutes }: { minutes: number | null }) {
  if (!minutes) return null;
  return <span className={`${base} bg-red-100 text-red-800`}>{fmt(messages.times.delay, { minutes })}</span>;
}

/** "Késik", with the original scheduled day and time ("Késés és törlés"). */
/**
 * "Slot hh:mm" (docs/spec/uzenetek.md, "Slotüzenetek (SAM, SRM)"); orange when
 * the planned off-block is too late for it.
 */
export function SlotBadge({ ctot, target, late }: { ctot: Date; target: Date; late: boolean }) {
  return (
    <span
      className={`${base} ${late ? "bg-orange-100 text-orange-800" : "bg-sky-100 text-sky-800"}`}
      title={fmt(messages.slot.badgeTitle, { ctot: formatTime(ctot), target: formatTime(target) })}
    >
      {late && "⚠ "}
      {fmt(messages.slot.badge, { time: formatTime(ctot) })}
    </span>
  );
}

export function LateBadge({ late }: { late: Lateness }) {
  if (!late.late || !late.scheduled) return null;
  const scheduled = `${formatDayShort(toLocalDate(late.scheduled))} ${formatTime(late.scheduled)}`;
  return (
    <span className={`${base} bg-orange-100 text-orange-800`}>{fmt(messages.late.scheduled, { time: scheduled })}</span>
  );
}

/** "Törölt járat" when both parts are cancelled, otherwise one badge per cancelled part. */
export function CancelBadges({ arrival, departure }: { arrival: boolean; departure: boolean }) {
  const style = `${base} bg-neutral-800 text-white`;
  if (arrival && departure) return <span className={style}>{messages.cancel.flightCancelled}</span>;
  return (
    <>
      {arrival && (
        <span className={style}>{fmt(messages.cancel.partCancelled, { part: messages.part.ARRIVAL_PART })}</span>
      )}
      {departure && (
        <span className={style}>{fmt(messages.cancel.partCancelled, { part: messages.part.DEPARTURE_PART })}</span>
      )}
    </>
  );
}

/**
 * "Az utolsó importból hiányzik" (docs/spec/jaratrend-import.md, "Érvényesség
 * és felülírás"): the planner decides about the flight.
 */
export function MissingBadge({ arrival, departure }: { arrival: boolean; departure: boolean }) {
  if (!arrival && !departure) return null;
  const parts = [
    arrival ? messages.import.dryRun.missingParts.ARRIVAL_PART : null,
    departure ? messages.import.dryRun.missingParts.DEPARTURE_PART : null,
  ].filter(Boolean);
  return (
    <span className={`${base} bg-orange-100 text-orange-900`}>
      {fmt(messages.import.missingBadge, { parts: parts.join(", ") })}
    </span>
  );
}

/** The task type of a task (docs/spec/jaratok.md, "Feladattípusok"): its short code, the name on hover. */
export function TaskTypeBadge({ taskType }: { taskType: { name: string; label: string } }) {
  return (
    <span className={`${base} bg-violet-100 font-mono text-violet-900`} title={taskType.name}>
      {taskType.label}
    </span>
  );
}

/** A task the rules do not ask for any more, kept for the work on it (docs/tervek/feladat-szabalyok.md, "Kiértékelés"). */
export function SurplusBadge({ surplus }: { surplus: boolean }) {
  return surplus ? (
    <span className={`${base} bg-orange-100 text-orange-900`} title={messages.rules.surplusHint}>
      {messages.rules.surplus}
    </span>
  ) : null;
}

/** No rule gave the flight a primary task. */
export function PrimaryFallbackBadge({ shown }: { shown: boolean }) {
  return shown ? (
    <span className={`${base} bg-orange-100 text-orange-900`} title={messages.rules.primaryFallbackHint}>
      {messages.rules.primaryFallback}
    </span>
  ) : null;
}

const qualificationStyle = {
  VALID: "bg-emerald-100 text-emerald-800",
  EXPIRING: "bg-amber-100 text-amber-900",
  EXPIRED: "bg-red-100 text-red-800",
  MISSING: "bg-neutral-100 text-neutral-600",
} as const;

/** The status of a qualification on a day (docs/spec/kepzes.md, "Jogosítás, képzés, képzési rekord"). */
export function QualificationStatusBadge({ status }: { status: keyof typeof qualificationStyle }) {
  return <span className={`${base} ${qualificationStyle[status]}`}>{messages.training.status[status]}</span>;
}

const processStyle = {
  IN_PROGRESS: "bg-sky-100 text-sky-800",
  READY: "bg-amber-100 text-amber-900",
  RELEASED: "bg-emerald-100 text-emerald-800",
  ABORTED: "bg-neutral-100 text-neutral-600",
} as const;

/** The state of a training process (docs/spec/kepzes.md, "Képzési folyamat"); "kibocsátható" stands out. */
export function ProcessStateBadge({ state }: { state: keyof typeof processStyle }) {
  return <span className={`${base} ${processStyle[state]}`}>{messages.processes.states[state]}</span>;
}

const partStyle = {
  NOT_REQUIRED: "bg-neutral-50 text-neutral-400",
  PENDING: "bg-sky-50 text-sky-800",
  PASSED: "bg-emerald-100 text-emerald-800",
} as const;

/** One part of a process: its name and where it stands. */
export function PartStateBadge({ label, state }: { label: string; state: keyof typeof partStyle }) {
  return (
    <span className={`${base} ${partStyle[state]}`}>
      {label}: {messages.processes.partStates[state]}
    </span>
  );
}

/** A task with on the job training on it (docs/spec/kepzes.md, "On the job gyakorlás (OJT)"). */
export function OjtBadge() {
  return (
    <span className={`${base} bg-fuchsia-100 font-semibold text-fuchsia-800`} title={messages.ojt.title}>
      {messages.ojt.badge}
    </span>
  );
}

const equipmentStyle = {
  OPERATIONAL: "bg-emerald-100 text-emerald-800",
  OUT_OF_SERVICE: "bg-red-100 text-red-800",
  RETIRED: "bg-neutral-100 text-neutral-500",
} as const;

/** The state of a piece of ground equipment (docs/spec/eszkozok.md, "Eszközök"). */
export function EquipmentStatusBadge({ status }: { status: keyof typeof equipmentStyle }) {
  return <span className={`${base} ${equipmentStyle[status]}`}>{messages.equipment.statuses[status]}</span>;
}

const deadlineStyle = {
  VALID: "bg-emerald-100 text-emerald-800",
  EXPIRING: "bg-amber-100 text-amber-900",
  EXPIRED: "bg-red-100 text-red-800",
  MISSING: "bg-neutral-100 text-neutral-600",
} as const;

/** A deadline of ground equipment, like the status of a qualification (docs/spec/eszkozok.md, "Eszközök"). */
export function DeadlineBadge({ status, label }: { status: keyof typeof deadlineStyle; label?: string }) {
  return <span className={`${base} ${deadlineStyle[status]}`}>{label ?? messages.equipment.deadlineStates[status]}</span>;
}

const faultStyle = {
  OPEN: "bg-red-100 text-red-800",
  IN_PROGRESS: "bg-amber-100 text-amber-900",
  CLOSED: "bg-neutral-100 text-neutral-600",
} as const;

/** The state of a fault (docs/spec/eszkozok.md, "Hibajegy"). */
export function FaultStatusBadge({ status }: { status: keyof typeof faultStyle }) {
  return <span className={`${base} ${faultStyle[status]}`}>{messages.faults.statuses[status]}</span>;
}

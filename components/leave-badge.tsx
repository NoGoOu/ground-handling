import type { LeaveStatus } from "@/generated/prisma/enums";
import { messages } from "@/lib/messages";

const t = messages.leave;
const COLORS: Record<LeaveStatus, string> = {
  REQUESTED: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
};

/** The state of a leave request, and whether it is one of the worker's own seven days. */
export function LeaveBadge({ status, ownRight }: { status: LeaveStatus; ownRight: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs font-medium">
      <span className={`rounded px-1.5 py-0.5 ${COLORS[status]}`}>{t.statuses[status]}</span>
      {ownRight && (
        <span title={t.ownRightHint} className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800">
          {t.ownRight}
        </span>
      )}
    </span>
  );
}

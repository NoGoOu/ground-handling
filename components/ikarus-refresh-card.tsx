import type { getRefreshStatus } from "@/lib/data/ikarus-refresh";
import { isRefreshOld, REFRESH_WARNING_MINUTES, type RefreshError } from "@/lib/ikarus/refresh";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { formatSize } from "@/lib/ops/backups";
import { diskUsage } from "@/lib/ops/disk";
import { formatDateTime, toLocalDate } from "@/lib/time";

const t = messages.ikarus.refresh;

/** How the continuous Ikarus refresh stands (docs/spec/jaratrend-import.md, "Folyamatos frissítés"), on the admin page. */
export function IkarusRefreshCard({ status, now }: { status: NonNullable<Awaited<ReturnType<typeof getRefreshStatus>>>; now: Date }) {
  const old = isRefreshOld(status, now);
  const time = formatDateTime(status.lastSuccessAt ?? status.startedAt);
  const text = status.lastSuccessAt ? (old ? t.card.old : t.card.success) : old ? t.card.neverOld : t.card.never;
  const error = status.lastError ? t.errors[status.lastError as RefreshError] : null;
  const disk = status.diskTotalBytes !== null && status.diskFreeBytes !== null ? diskUsage(Number(status.diskTotalBytes), Number(status.diskFreeBytes)) : null;
  return (
    <section className="flex flex-col gap-1 rounded-xl border border-neutral-200 bg-white p-4 text-sm">
      <h2 className="text-base font-semibold">{t.card.title}</h2>
      <p className={old ? "font-medium text-red-700" : "text-neutral-700"}>
        {fmt(text, { time, created: status.created, changed: status.changed, minutes: REFRESH_WARNING_MINUTES })}
      </p>
      {status.conflicts > 0 && <p className="text-neutral-700">{fmt(t.card.conflicts, { count: status.conflicts })}</p>}
      <p className="text-neutral-600">
        {status.lastErrorAt && error
          ? fmt(t.card.error, { time: formatDateTime(status.lastErrorAt), error: fmt(error, { status: status.lastHttpStatus ?? "" }) })
          : t.card.noError}
      </p>
      {status.snapshotMissed && <p className="font-medium text-red-700">{t.card.missed}</p>}
      <p className="text-neutral-700">
        {status.firstSnapshotAt
          ? fmt(t.card.snapshots, { count: status.snapshotCount, day: toLocalDate(status.firstSnapshotAt), size: formatSize(Number(status.snapshotBytes)) })
          : t.card.noSnapshots}
      </p>
      {disk && (
        <p className={disk.warning ? "font-medium text-red-700" : "text-neutral-700"}>
          {fmt(disk.warning ? t.card.diskWarning : t.card.disk, { used: disk.usedPercent, free: formatSize(disk.freeBytes), total: formatSize(disk.totalBytes) })}
        </p>
      )}
    </section>
  );
}

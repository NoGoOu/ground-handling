"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { OjtBadge, StatusBadge, SurplusBadge } from "@/components/badges";
import { TimelineWindows } from "@/components/task-timeline";
import type { BoardBox } from "@/lib/board";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { formatTimeOnDay } from "@/lib/time";
import { LockButton } from "../dispatch/lock-button";
import { loadBoxTimeline, type BoxTimeline } from "./actions";

const t = messages.board.details;

export function conflictTitle(box: Pick<BoardBox, "conflicts" | "qualificationGaps">): string {
  return box.conflicts
    .map((kind) =>
      kind === "QUALIFICATION" && box.qualificationGaps
        ? fmt(messages.board.qualificationConflict, { list: box.qualificationGaps })
        : messages.board.conflicts[kind],
    )
    .join(" · ");
}

/**
 * The details of the opened box, under its lane; as wide as what is seen of the
 * board, also when that is scrolled sideways (docs/spec/feladat-idovonal.md, "Hol látszik").
 */
export function BoxDetails({
  box,
  agentName,
  openAdHoc,
  showLock,
  canLock,
  day,
  onClose,
}: {
  box: BoardBox;
  agentName: string | null;
  openAdHoc: boolean;
  /** Whether the automatic dispatcher is used, and the viewer may lock. */
  showLock: boolean;
  canLock: boolean;
  day: string;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<BoxTimeline | "loading" | "failed">("loading");
  const { taskId, part, adHocId } = box;
  // Again when the box moves, e.g. after a delay.
  const [from, to] = [+box.start, +box.end];
  useEffect(() => {
    // An ad hoc task has no segments.
    if (adHocId) return;
    let current = true;
    loadBoxTimeline(taskId, part).then(
      (data) => current && setLoaded(data),
      () => current && setLoaded("failed"),
    );
    return () => {
      current = false;
    };
  }, [taskId, part, adHocId, from, to]);
  const href = adHocId ? openAdHoc && `/ad-hoc/${adHocId}` : typeof loaded === "object" && loaded.canOpen && `/tasks/${taskId}`;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <section aria-label={box.flightLabel} className="sticky left-0 flex w-[100cqw] flex-col gap-3 border-t border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">{box.flightLabel}</h2>
        {box.taskTypeCode && <span className="font-mono text-xs text-violet-800">{box.taskTypeCode}</span>}
        <StatusBadge status={box.status} />
        <SurplusBadge surplus={!!box.surplus} />
        {box.ojt && <OjtBadge />}
        {showLock && canLock && !box.ojt && <LockButton boxId={box.id} adHoc={!!box.adHocId} locked={!!box.locked} withText />}
        <span className="ml-auto flex items-center gap-4 text-sm">
          {href && (
            <Link href={href} className="text-sky-700 hover:underline">
              {adHocId ? t.openAdHoc : t.open}
            </Link>
          )}
          <button type="button" onClick={onClose} className="text-neutral-700 hover:underline">
            {t.close}
          </button>
        </span>
      </div>
      <div className="flex flex-col gap-0.5 text-sm text-neutral-700">
        <p>
          {fmt(adHocId ? t.adHocPlace : t.place, { stand: box.stand, from: formatTimeOnDay(box.start, day), to: formatTimeOnDay(box.end, day) })} ·{" "}
          {agentName ? fmt(box.ojt ? t.trainee : t.agent, { name: agentName }) : messages.board.unassigned}
        </p>
        {box.late && <p className="text-orange-700">⏱ {box.late}</p>}
        {box.conflicts.length > 0 && <p className="text-red-800">⚠ {conflictTitle(box)}</p>}
      </div>
      {adHocId ? null : typeof loaded === "object" && loaded.timeline ? (
        <TimelineWindows data={loaded.timeline} day={day} />
      ) : (
        <p className="text-sm text-neutral-600">{typeof loaded === "object" ? t.noTimeline : t[loaded]}</p>
      )}
    </section>
  );
}

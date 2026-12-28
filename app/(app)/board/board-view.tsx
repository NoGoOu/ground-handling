"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState, useTransition, type DragEvent, type MouseEvent, type ReactNode } from "react";
import { ActionFeedback } from "@/components/action-feedback";
import { NowLine } from "@/components/now-line";
import type { ActionResult } from "@/lib/action";
import { loadLevel, type DutyCoverage } from "@/lib/dispatch/coverage";
import type { Board, BoardBlock, BoardBox } from "@/lib/board";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { formatTime, formatTimeOnDay } from "@/lib/time";
import type { TimeWindow } from "@/lib/turnaround";
import { LANE_LABEL_WIDTH, percent, windowStyle, type Range } from "./board-layout";
import { setLock } from "../dispatch/actions";
import { BoxDetails, conflictTitle } from "./box-details";

const t = messages.board;
const d = messages.dispatch;

const LONG_TOUCH_MS = 550;
const LEVEL_STYLE = { OVERLOADED: "font-semibold text-red-700", IDLE: "text-orange-700", NORMAL: "text-neutral-600" };

/** The unassigned lane has no agent id. */
const UNASSIGNED = "";

type Action = (state: ActionResult | null, formData: FormData) => Promise<ActionResult>;

function TaskBox({
  box,
  range,
  day,
  canOpen,
  draggable,
  opened,
  marked,
  onOpen,
  onDragStart,
  onLock,
}: {
  box: BoardBox;
  range: Range;
  day: string;
  canOpen: boolean;
  draggable: boolean;
  opened: boolean;
  onOpen: (box: BoardBox) => void;
  onDragStart: (event: DragEvent<HTMLAnchorElement>, box: BoardBox) => void;
  marked: boolean;
  onLock: ((box: BoardBox) => void) | null;
}) {
  const conflicted = box.conflicts.length > 0;
  const mark = !marked || box.ojt ? null : box.locked ? "LOCKED" : box.agentId ? "AUTO" : null;
  // A long touch does what the right button does; the browser's own menu and
  // the click after the touch are held back.
  const touch = useRef<{ timer: number; done: boolean } | null>(null);
  const lock = box.ojt ? null : onLock;
  const endTouch = () => window.clearTimeout(touch.current?.timer);
  // A trainee's box is not dragged: the trainee is set on the task page
  // (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
  if (box.ojt) draggable = false;
  const title = `${box.ojt ? `${messages.ojt.badge} · ` : ""}${box.taskTypeCode ? `${box.taskTypeCode} · ` : ""}${fmt(box.adHocId ? t.adHocTitle : t.boxTitle, {
    flight: box.flightLabel,
    stand: box.stand,
    from: formatTimeOnDay(box.start, day),
    to: formatTimeOnDay(box.end, day),
  })}${box.late ? ` · ${box.late}` : ""}${box.surplus ? ` · ${messages.rules.surplus}` : ""}${mark ? ` · ${mark === "LOCKED" ? d.lock.lockedShort : d.lock.auto}` : ""}${conflicted ? ` · ${conflictTitle(box)}` : ""}`;

  return (
    <Link
      href={!canOpen ? `/board?date=${day}` : box.adHocId ? `/ad-hoc/${box.adHocId}` : `/tasks/${box.taskId}`}
      title={title}
      aria-label={title}
      aria-expanded={opened}
      draggable={draggable}
      // A plain click opens the details; the address still leads to the task,
      // e.g. on a new tab; to the board itself when the viewer may not open it.
      onClick={(event: MouseEvent) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const locked = touch.current?.done;
        touch.current = null;
        if (!locked) onOpen(box);
      }}
      onTouchStart={() => {
        if (!lock) return;
        const started = { timer: 0, done: false };
        started.timer = window.setTimeout(() => {
          started.done = true;
          lock(box);
        }, LONG_TOUCH_MS);
        touch.current = started;
      }}
      onTouchMove={endTouch}
      onTouchEnd={endTouch}
      onTouchCancel={endTouch}
      onContextMenu={(event: MouseEvent) => {
        if (!lock) return;
        event.preventDefault();
        // Android opens a menu on a long touch too, and may end the touch with it; iOS has only the timer.
        if (touch.current?.done) return;
        endTouch();
        if (touch.current) touch.current.done = true;
        lock(box);
      }}
      onDragStart={(event) => onDragStart(event, box)}
      style={windowStyle(range, box)}
      className={`absolute inset-y-1.5 z-10 flex flex-col justify-center overflow-hidden rounded-md border px-1.5 text-xs leading-tight ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${
        conflicted
          ? "border-2 border-red-500 bg-red-50 text-red-900"
          : box.ojt
            ? "border-dashed border-fuchsia-400 bg-fuchsia-50 text-fuchsia-900 hover:bg-fuchsia-100"
            : box.adHocId
              ? "border-teal-400 bg-teal-50 text-teal-900 hover:bg-teal-100"
            : "border-sky-300 bg-sky-100 text-sky-900 hover:bg-sky-200"
      } ${opened ? "ring-2 ring-sky-700" : ""}`}
    >
      {/* In the corner, so that a narrow box keeps its text. */}
      {mark && <span className="absolute top-0 right-0.5 text-[9px] leading-3">{mark === "LOCKED" ? "🔒" : "⚙"}</span>}
      <span className="truncate font-semibold">
        {box.ojt && <span className="mr-1 text-[10px] font-bold text-fuchsia-800">{messages.ojt.badge}</span>}
        {box.late && <span className="mr-1 text-orange-700">⏱</span>}
        {box.surplus && <span className="mr-1 text-orange-700">✕</span>}
        {box.taskTypeCode && <span className="mr-1 font-mono text-[10px] text-violet-800">{box.taskTypeCode}</span>}
        {box.flightLabel}
      </span>
      <span className="truncate text-[11px] text-neutral-600">
        {box.stand} · {formatTimeOnDay(box.start, day)}
      </span>
    </Link>
  );
}

/** A non-operative segment: striped, behind the task boxes. */
function Block({ block, range, day }: { block: BoardBlock; range: Range; day: string }) {
  const title = [
    fmt(t.blockTitle, {
      label: block.label,
      from: formatTimeOnDay(block.segment.start, day),
      to: formatTimeOnDay(block.segment.end, day),
    }),
    fmt(t.blockWithTravel, { from: formatTimeOnDay(block.start, day), to: formatTimeOnDay(block.end, day) }),
    block.location,
    block.description,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      title={title}
      aria-label={title}
      style={windowStyle(range, block)}
      className="absolute inset-y-1 z-0 flex items-center overflow-hidden rounded border border-violet-300 bg-violet-100 px-1.5 text-[11px] leading-tight text-violet-900 [background-image:repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(124,58,237,0.18)_4px,rgba(124,58,237,0.18)_8px)]"
    >
      <span className="truncate font-medium">{block.label}</span>
    </div>
  );
}

function Lane({
  label,
  sublabel,
  range,
  day,
  boxes,
  shifts,
  blocks,
  emptyText,
  dropTarget,
  canAssign,
  opened,
  details,
  marked,
  onOpen,
  onDragStart,
  onDrop,
  onLock,
  canOpen,
  coverage,
}: {
  label: string;
  sublabel?: string;
  range: Range;
  day: string;
  boxes: BoardBox[];
  shifts?: TimeWindow[];
  blocks?: BoardBlock[];
  emptyText?: string;
  dropTarget: { id: string; active: boolean };
  canAssign: boolean;
  /** The id of the box whose details are shown. */
  opened: string | null;
  /** Of the opened box, shown under its own lane. */
  details: ReactNode;
  /** Whether the locks and the dispatcher's own boxes are marked. */
  marked: boolean;
  onOpen: (box: BoardBox) => void;
  onDragStart: (event: DragEvent<HTMLAnchorElement>, box: BoardBox) => void;
  onDrop: (agentId: string, boxId: string) => void;
  /** Null when there are no locks to set. */
  onLock: ((box: BoardBox) => void) | null;
  canOpen: (box: BoardBox) => boolean;
  coverage?: readonly DutyCoverage[];
}) {
  const [over, setOver] = useState(false);

  return (
    <div className="border-b border-neutral-200 last:border-b-0">
      <div className="flex">
        <div className={`${LANE_LABEL_WIDTH} border-r border-neutral-200 px-3 py-2`}>
          <div className="truncate font-medium">{label}</div>
          {sublabel && <div className="truncate text-xs text-orange-700">{sublabel}</div>}
          {coverage?.map(({ dutyId, ratio }) => {
            const level = loadLevel(ratio);
            const text = fmt(d.coverage.lane, { percent: Math.round(ratio! * 100) });
            return (
              <div key={dutyId} title={level ? `${text} · ${d.coverage.levels[level]}` : text} className={`truncate text-xs tabular-nums ${LEVEL_STYLE[level ?? "NORMAL"]}`}>
                {level ? `${Math.round(ratio! * 100)}% · ${d.coverage.levels[level]}` : text}
              </div>
            );
          })}
        </div>
        <div
          // Both dragenter and dragover have to allow the drop, or some browsers
          // refuse it.
          onDragEnter={(event) => {
            if (!canAssign || !dropTarget.active) return;
            event.preventDefault();
            setOver(true);
          }}
          onDragOver={(event) => {
            if (!canAssign || !dropTarget.active) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            onDrop(dropTarget.id, event.dataTransfer.getData("text/plain"));
          }}
          className={`relative h-16 flex-1 transition-colors ${over ? "bg-sky-100" : "bg-neutral-50"}`}
        >
          {shifts?.map((shift, index) => (
            <div key={index} className="absolute inset-y-1 rounded bg-sky-50" style={windowStyle(range, shift)} />
          ))}
          {blocks?.map((block) => (
            <Block key={block.id} block={block} range={range} day={day} />
          ))}
          {boxes.map((box) => (
            <TaskBox key={box.id} box={box} canOpen={canOpen(box)} range={range} day={day} draggable={canAssign} opened={opened === box.id} onOpen={onOpen} onDragStart={onDragStart} onLock={onLock} marked={marked} />
          ))}
          {boxes.length === 0 && !blocks?.length && emptyText && (
            <span className="absolute inset-0 flex items-center justify-center text-xs text-neutral-500">
              {over ? t.dropHere : emptyText}
            </span>
          )}
          <NowLine startMs={range.startMs} endMs={range.endMs} />
        </div>
      </div>
      {boxes.some((box) => box.id === opened) && details}
    </div>
  );
}

export function BoardView({
  board,
  range,
  ticks,
  day,
  canAssign,
  openAdHoc,
  openTasks,
  coverage,
  action,
}: {
  board: Board;
  range: Range;
  ticks: Date[];
  day: string;
  canAssign: boolean;
  /** Whether the pages of the ad hoc tasks are open to the viewer. */
  openAdHoc: boolean;
  /** The tasks whose page is open to the viewer. */
  openTasks: ReadonlySet<string>;
  /** Of the shifts; null while the automatic dispatcher is not used, and then no locks show either. */
  coverage: readonly DutyCoverage[] | null;
  action: Action;
}) {
  const [result, formAction, pending] = useActionState(action, null);
  const [lastTarget, setLastTarget] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [locking, startLock] = useTransition();
  const [lockResult, setLockResult] = useState<ActionResult | null>(null);
  const canOpen = (box: BoardBox) => (box.adHocId ? openAdHoc : openTasks.has(box.taskId));
  const onOpen = (box: BoardBox) => setOpened(box.id === opened ? null : box.id);
  // From the board, so that a new assignment shows in the details too.
  const shown = [{ agent: null, boxes: board.unassigned }, ...board.lanes].flatMap(({ agent, boxes }) => boxes.map((box) => ({ box, agent }))).find(({ box }) => box.id === opened);

  // The dragged box travels in the drag event itself (id = "<taskId>:<part>"),
  // so no component state has to be up to date when the drop fires.
  const onDragStart = (event: DragEvent<HTMLAnchorElement>, box: BoardBox) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", box.id);
  };

  const onDrop = (agentId: string, boxId: string) => {
    const separator = boxId.indexOf(":");
    if (!canAssign || separator < 0) return;

    const formData = new FormData();
    const id = boxId.slice(0, separator);
    const adHoc = [board.unassigned, ...board.lanes.map((lane) => lane.boxes)].flat().find((box) => box.id === boxId)?.adHocId;
    formData.set(adHoc ? "placeId" : "taskId", id);
    formData.set("part", boxId.slice(separator + 1));
    formData.set("agentId", agentId);
    setLastTarget(agentId);
    startTransition(() => formAction(formData));
  };

  const onLock =
    coverage && canAssign
      ? (box: BoardBox) =>
          startLock(async () => setLockResult(await setLock(box.id, !!box.adHocId, !box.locked)))
      : null;

  const details = shown && (
    <BoxDetails key={shown.box.id} box={shown.box} agentName={shown.agent?.name ?? null} openAdHoc={openAdHoc} showLock={!!coverage} canLock={canAssign} day={day} onClose={() => setOpened(null)} />
  );

  const successText =
    lastTarget === UNASSIGNED ? t.cleared : lastTarget === null ? undefined : t.assigned;

  return (
    <div className="flex flex-col gap-2">
      {canAssign && <p className="text-sm text-neutral-600">{t.dragHint}</p>}
      <div className={`@container overflow-x-auto rounded-xl border border-neutral-200 bg-white ${pending || locking ? "opacity-70" : ""}`}>
        <div className="min-w-[60rem]">
          {/* Hour axis */}
          <div className="flex border-b border-neutral-200 bg-neutral-50">
            <div className={`${LANE_LABEL_WIDTH} border-r border-neutral-200`} />
            <div className="relative h-7 flex-1">
              {ticks.map((tick) => (
                <span
                  key={`line-${tick.toISOString()}`}
                  className="absolute inset-y-0 w-px bg-neutral-200"
                  style={{ left: `${percent(range, tick)}%` }}
                />
              ))}
              {ticks.map((tick) => (
                <span
                  key={tick.toISOString()}
                  className="absolute top-1 -translate-x-1/2 text-[11px] text-neutral-500 tabular-nums"
                  style={{ left: `${percent(range, tick)}%` }}
                >
                  {formatTime(tick)}
                </span>
              ))}
              <NowLine startMs={range.startMs} endMs={range.endMs} withLabel />
            </div>
          </div>

          <Lane
            label={t.unassigned}
            range={range}
            day={day}
            boxes={board.unassigned}
            emptyText={t.allAssigned}
            dropTarget={{ id: UNASSIGNED, active: true }}
            onLock={onLock}
            canAssign={canAssign}
            opened={opened}
            details={details}
            marked={!!coverage}
            onOpen={onOpen}
            onDragStart={onDragStart}
            onDrop={onDrop}
            canOpen={canOpen}
          />

          {board.lanes.map((lane) => (
            <Lane
              key={lane.agent.id}
              label={lane.agent.name}
              sublabel={lane.hasShift ? undefined : t.noShift}
              coverage={coverage?.filter((duty) => duty.agentId === lane.agent.id && duty.ratio !== null)}
              onLock={onLock}
              range={range}
              day={day}
              boxes={lane.boxes}
              shifts={lane.shifts}
              blocks={lane.blocks}
              dropTarget={{ id: lane.agent.id, active: true }}
              canAssign={canAssign}
              opened={opened}
              details={details}
              marked={!!coverage}
              onOpen={onOpen}
              onDragStart={onDragStart}
              onDrop={onDrop}
              canOpen={canOpen}
            />
          ))}
        </div>
      </div>
      <ActionFeedback result={result} successText={successText} />
      {lockResult?.ok === false && <ActionFeedback result={lockResult} />}
    </div>
  );
}

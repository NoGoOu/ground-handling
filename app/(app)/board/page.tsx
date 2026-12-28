import Link from "next/link";
import { DateNav } from "@/components/date-nav";
import { boardRange, hourTicks } from "@/lib/board";
import { getBoardForDay } from "@/lib/data/board";
import { getDayCoverage, getDispatchState } from "@/lib/data/dispatch";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canAssignTasks, canOpenAdHoc, canOpenDispatch, canViewBoard, canViewTask } from "@/lib/permissions";
import { dateParam } from "@/lib/search-params";
import { requireCapability } from "@/lib/session";
import { localDayRange, toLocalDate } from "@/lib/time";
import { assignBox } from "./actions";
import { BoardView } from "./board-view";

const t = messages.board;
const d = messages.dispatch;

export default async function BoardPage(props: PageProps<"/board">) {
  const user = await requireCapability(canViewBoard);
  const { date: dateValue } = await props.searchParams;
  const date = dateParam(dateValue);
  const [board, { inUse, enabled }] = await Promise.all([getBoardForDay(date), getDispatchState()]);
  const coverage = inUse ? await getDayCoverage(date) : null;

  const allWindows = [...board.unassigned, ...board.lanes.flatMap((lane) => [...lane.boxes, ...lane.shifts])];
  const window = boardRange(localDayRange(date), allWindows);
  const range = { startMs: window.start.getTime(), endMs: window.end.getTime() };
  // The stored agents are on the boxes; a quick turnaround has one box.
  const openTasks = new Set(
    [...Map.groupBy([...board.unassigned, ...board.lanes.flatMap((lane) => lane.boxes)], (box) => box.taskId)].flatMap(([taskId, boxes]) => {
      const [arrival = null, departure = null] = boxes.flatMap((box) => (box.agentId && !box.ojt ? [box.agentId] : []));
      const trainee = boxes.some((box) => box.ojt && box.agentId === user.id) ? user.id : null;
      return canViewTask(user, { arrivalAgentId: arrival, departureAgentId: departure, type: null, arrivalTraineeId: trainee }) ? [taskId] : [];
    }),
  );
  const hasAnything = board.lanes.length > 0 || board.unassigned.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{messages.pages.board}</h1>
      <DateNav basePath="/board" date={date} today={toLocalDate(new Date())} />
      <p className="text-sm text-neutral-600">
        {t.legend}
        {inUse && ` ${d.lock.legend}`}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {canOpenDispatch(user) && (
          <Link href={`/dispatch?date=${date}`} className="text-sky-700 hover:underline">
            {d.title}: {enabled ? d.on : d.off}
          </Link>
        )}
        {coverage && coverage.duties.length > 0 && (
          <span className="font-medium">{fmt(d.coverage.summary, { target: Math.round(coverage.target * 100), spread: Math.round(coverage.spread) })}</span>
        )}
      </div>

      {!hasAnything ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-neutral-600">{t.empty}</p>
      ) : (
        <BoardView
          board={board}
          range={range}
          ticks={hourTicks(window)}
          day={date}
          canAssign={canAssignTasks(user)}
          openAdHoc={canOpenAdHoc(user)}
          openTasks={openTasks}
          coverage={coverage?.duties ?? null}
          action={assignBox.bind(null, date)}
        />
      )}
    </div>
  );
}

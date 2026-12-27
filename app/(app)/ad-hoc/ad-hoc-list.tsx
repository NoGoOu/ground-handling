import Link from "next/link";
import { StatusBadge, TaskTypeBadge } from "@/components/badges";
import type { AdHocTaskView } from "@/lib/data/adhoc";
import type { OpenWindow } from "@/lib/data/dispatch";
import { flightLabel } from "@/lib/flight";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { formatTimeOnDay } from "@/lib/time";

const t = messages.adHoc;
const c = t.columns;

/** The ad hoc tasks of a day (docs/tervek/adhoc-feladatok.md, "Hol látszik"); a place without an agent stands out. */
export function AdHocList({ tasks, day, open }: { tasks: readonly AdHocTaskView[]; day: string; /** What the automatic dispatcher left with nobody. */ open: readonly OpenWindow[] }) {
  const reasons = new Map(open.map((window) => [window.windowId, window.reason]));
  const places = tasks.flatMap((task) => task.places);
  if (tasks.length === 0) return <p className="text-sm text-neutral-600">{t.empty}</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-neutral-600">
        {fmt(t.count, { tasks: tasks.length, places: places.length, open: places.filter((place) => !place.agent).length })}
      </p>
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600 uppercase">
            <tr>
              {[c.name, c.time, c.location, c.requires, c.places].map((label) => (
                <th key={label} className="px-3 py-2">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {tasks.map((task) => (
              <tr key={task.id} className="align-top">
                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/ad-hoc/${task.id}`} className="font-semibold text-sky-700 hover:underline">
                      {task.name}
                    </Link>
                    <TaskTypeBadge taskType={{ name: task.taskType.name, label: task.taskType.code }} />
                  </div>
                  {task.flight && <div className="text-xs text-neutral-500">{flightLabel(task.flight)}</div>}
                </td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {formatTimeOnDay(task.start, day)}–{formatTimeOnDay(task.end, day)}
                </td>
                <td className="px-3 py-2">{task.location ?? "–"}</td>
                <td className="px-3 py-2">{task.requirements.map((r) => r.qualification.code).join(", ") || "–"}</td>
                <td className="px-3 py-2">
                  <ul className="flex flex-col gap-1">
                    {task.places.map((place) => (
                      <li key={place.id} className="flex flex-wrap items-center gap-2">
                        {task.places.length > 1 && <span className="text-neutral-500 tabular-nums">{place.number}.</span>}
                        {place.agent ? (
                          <span>{place.agent.name}</span>
                        ) : (
                          <span className="rounded bg-orange-100 px-1.5 font-medium text-orange-900">{t.unassigned}</span>
                        )}
                        {!place.agent && reasons.has(`${place.id}:WHOLE`) && <span className="text-orange-800">{messages.dispatch.open.reasons[reasons.get(`${place.id}:WHOLE`)!]}</span>}
                        <StatusBadge status={place.status} />
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

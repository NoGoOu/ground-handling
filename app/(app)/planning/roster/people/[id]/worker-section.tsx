import { getWorker } from "@/lib/data/roster-settings";
import { messages } from "@/lib/messages";
import { LABOUR } from "@/lib/rostering/limits";
import { timeText, WORKER_FIELDS, type WorkerFormInput } from "@/lib/validation/roster-maker";
import { saveWorkerAction } from "./actions";
import { WorkerForm } from "./worker-form";

const t = messages.rosterMaker.worker;

/** The working time of an agent, on their admin page and in the planner's area (docs/tervek/beosztas-keszito.md, "A dolgozó beállításai"). */
export async function WorkerSection({ userId }: { userId: string }) {
  const worker = await getWorker(userId);
  const empty = Object.fromEntries(WORKER_FIELDS.map((key) => [key, ""])) as WorkerFormInput;
  const initial: WorkerFormInput = {
    ...empty,
    employment: worker?.employment ?? "FULL_TIME",
    weeklyHours: String(worker?.weeklyHours ?? LABOUR.fullWeekHours),
    rhythm: worker?.rhythm ?? "THREE_TWO",
    cycleStart: worker?.cycleStart ?? "",
    preference: worker?.preference ?? "",
    note: worker?.note ?? "",
    ...Object.fromEntries((worker?.fixedDays ?? []).flatMap((d) => [[`start${d.weekday}`, timeText(d.startMinutes)], [`end${d.weekday}`, timeText(d.endMinutes)]])),
  };
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
      <div>
        <h2 className="text-lg font-semibold">{t.title}</h2>
        <p className="text-sm text-neutral-600">{t.hint}</p>
      </div>
      <WorkerForm action={saveWorkerAction.bind(null, userId)} initial={initial} />
    </section>
  );
}

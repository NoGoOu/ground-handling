import { AD_HOC_TASK_TYPE } from "@/lib/data/task-types";
import { listAgentOptions } from "@/lib/data/users";
import { messages } from "@/lib/messages";
import { canAssignToAgent, canManageAdHoc } from "@/lib/permissions";
import { dateParam } from "@/lib/search-params";
import { requireCapability } from "@/lib/session";
import { parseLocalDateTime, toLocalDate, toLocalDateTimeInput } from "@/lib/time";
import { AdHocForm } from "../ad-hoc-form";
import { createAdHoc } from "../actions";
import { loadAdHocChoices } from "../form-data";

const t = messages.adHoc;
const QUARTER_MS = 15 * 60_000;

/** The times offered: from the next quarter of an hour today, from 08:00 on another day; an hour long. */
function offeredTimes(date: string, now: Date) {
  const start = date === toLocalDate(now) ? new Date(Math.ceil(now.getTime() / QUARTER_MS) * QUARTER_MS) : parseLocalDateTime(`${date}T08:00`)!;
  return { start: toLocalDateTimeInput(start), end: toLocalDateTimeInput(new Date(start.getTime() + 4 * QUARTER_MS)) };
}

export default async function NewAdHocPage(props: PageProps<"/ad-hoc/new">) {
  const user = await requireCapability(canManageAdHoc);
  const date = dateParam((await props.searchParams).date);
  const [choices, agents] = await Promise.all([loadAdHocChoices(date, null), listAgentOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.create}</h1>
      <AdHocForm
        action={createAdHoc}
        choices={choices}
        agents={agents.filter((agent) => canAssignToAgent(user, agent.id)).map(({ id, name }) => ({ id, name }))}
        initial={{
          name: "",
          description: "",
          taskTypeId: AD_HOC_TASK_TYPE.id,
          ...offeredTimes(date, new Date()),
          travelBeforeMinutes: "0",
          travelAfterMinutes: "0",
          headcount: "1",
          location: "",
          flightId: "",
          agentId: "",
          requires: [],
        }}
        submitLabel={t.form.submit}
        cancelHref={`/ad-hoc?date=${date}`}
      />
    </div>
  );
}

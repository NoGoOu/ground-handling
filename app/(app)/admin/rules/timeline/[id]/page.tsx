import Link from "next/link";
import { notFound } from "next/navigation";
import { listSegmentElements, loadTimelineSetup } from "@/lib/data/timeline-setup";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageAirlines } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { saveTimeline } from "./actions";
import { TimelineEditor } from "./editor";

const t = messages.timeline;

/** The segment editor (docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)") of one airline's times. */
export default async function TimelinePage(props: PageProps<"/admin/rules/timeline/[id]">) {
  await requireCapability(canManageAirlines);
  const { id } = await props.params;
  const [setup, elements] = await Promise.all([loadTimelineSetup(id), listSegmentElements()]);
  if (!setup) notFound();

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/rules#times" className="self-start text-sm text-sky-700 hover:underline">
        {messages.ruleSheets.back}
      </Link>
      {setup === "noRule" ? (
        <>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-neutral-700">{t.noRule}</p>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">
            {fmt(t.heading, { airline: `${setup.airline} ${setup.airlineName}`, taskType: setup.taskType })}
            {setup.character !== "ANY" && ` · ${messages.ruleSheets.values.flightCharacter[setup.character]}`}
          </h1>
          <p className="max-w-3xl text-sm text-neutral-600">{fmt(t.intro, { rule: setup.rule })}</p>
          <TimelineEditor frame={setup.frame} opened={setup.draft} elements={elements} save={saveTimeline.bind(null, id)} />
        </>
      )}
    </div>
  );
}

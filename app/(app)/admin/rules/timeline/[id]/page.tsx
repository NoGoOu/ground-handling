import Link from "next/link";
import { notFound } from "next/navigation";
import { listSegmentElements, loadTimelineSetups, type TimelineSetup } from "@/lib/data/timeline-setup";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageAirlines } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { copyTimeline, saveTimeline } from "./actions";
import { TimelineEditor } from "./editor";

const t = messages.timeline;

const label = (setup: TimelineSetup) =>
  [`${setup.airline} ${setup.airlineName}`, setup.taskType, ...(setup.character === "ANY" ? [] : [messages.ruleSheets.values.flightCharacter[setup.character]])].join(" · ");

/** The segment editor (docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)") of one airline's times. */
export default async function TimelinePage(props: PageProps<"/admin/rules/timeline/[id]">) {
  await requireCapability(canManageAirlines);
  const { id } = await props.params;
  const [setups, elements] = await Promise.all([loadTimelineSetups(), listSegmentElements()]);
  const setup = setups.get(id);
  if (!setup) notFound();
  const others = [...setups.values()].filter((other): other is TimelineSetup => other !== "noRule" && other.id !== id);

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
          <h1 className="text-2xl font-bold">{fmt(t.heading, { name: label(setup) })}</h1>
          <p className="max-w-3xl text-sm text-neutral-600">{fmt(t.intro, { rule: setup.rule })}</p>
          <TimelineEditor
            frame={setup.frame}
            opened={setup.draft}
            elements={elements}
            targets={others.map((other) => ({ id: other.id, label: label(other), segments: other.draft.segments.length }))}
            save={saveTimeline.bind(null, id)}
            copy={copyTimeline.bind(null, id)}
          />
        </>
      )}
    </div>
  );
}

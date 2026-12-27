import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { canPlan } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { WorkerSection } from "./worker-section";

export default async function WorkerPage(props: PageProps<"/planning/roster/people/[id]">) {
  await requireCapability(canPlan);
  const { id } = await props.params;
  const agent = await prisma.user.findFirst({ where: { id, teamId: { not: null } }, select: { name: true, team: { select: { name: true } } } });
  if (!agent) notFound();
  return (
    <div className="flex flex-col gap-4">
      <Link href="/planning/roster" className="self-start text-sm text-sky-700 hover:underline">
        {messages.rosterMaker.backToMonth}
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{agent.name}</h1>
        <p className="text-sm text-neutral-600">{agent.team?.name}</p>
      </div>
      <WorkerSection userId={id} />
    </div>
  );
}

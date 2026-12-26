import Link from "next/link";
import { notFound } from "next/navigation";
import { loadSetup } from "@/lib/data/rule-setup";
import { messages } from "@/lib/messages";
import { canManageAirlines } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { saveRow } from "../../rules/actions";
import { lookupsOf, valuesOf } from "../../rules/form-data";
import { RowForm } from "../../rules/forms";

const t = messages.airlineForm;

export default async function AirlinePage(props: PageProps<"/admin/airlines/[id]">) {
  await requireCapability(canManageAirlines);
  const { id } = await props.params;
  const { setup } = await loadSetup();
  const airline = setup.airlines.find((a) => a.id === id);
  if (!airline) notFound();
  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/airlines" className="self-start text-sm text-sky-700 hover:underline">
        {messages.admin.back}
      </Link>
      <h1 className="text-2xl font-bold">
        {t.editTitle}: {airline.name}
      </h1>
      <p className="max-w-3xl text-sm text-neutral-600">
        {t.hint}{" "}
        <Link href="/admin/rules" className="text-sky-700 hover:underline">
          {messages.ruleSheets.title}
        </Link>
      </p>
      <RowForm sheet="airlines" action={saveRow.bind(null, "airlines", id)} values={valuesOf("airlines", airline)} lookups={lookupsOf(setup)} back="/admin/airlines" />
    </div>
  );
}

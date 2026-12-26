import { loadSetup } from "@/lib/data/rule-setup";
import { messages } from "@/lib/messages";
import { canManageAirlines } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { saveRow } from "../../rules/actions";
import { lookupsOf, newValues } from "../../rules/form-data";
import { RowForm } from "../../rules/forms";

export default async function NewAirlinePage() {
  await requireCapability(canManageAirlines);
  const { setup } = await loadSetup();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{messages.airlineForm.newTitle}</h1>
      <RowForm sheet="airlines" action={saveRow.bind(null, "airlines", null)} values={newValues("airlines", setup)} lookups={lookupsOf(setup)} back="/admin/airlines" />
    </div>
  );
}

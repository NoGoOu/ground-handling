import Link from "next/link";
import { RowButton } from "@/components/row-button";
import { listSegmentElements } from "@/lib/data/timeline-setup";
import { messages } from "@/lib/messages";
import { canManageAirlines } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { deleteElement, saveElement } from "./actions";
import { ElementForm } from "./element-form";

const t = messages.timeline.elements;

export default async function SegmentElementsPage() {
  await requireCapability(canManageAirlines);
  const elements = await listSegmentElements();
  const next = Math.min(Math.max(0, ...elements.map((e) => e.order)) + 10, 9999);

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/rules#times" className="self-start text-sm text-sky-700 hover:underline">
        {messages.ruleSheets.back}
      </Link>
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <p className="max-w-3xl text-sm text-neutral-600">{t.hint}</p>

      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{t.create}</h2>
        <ElementForm key={elements.length} action={saveElement.bind(null, null)} initial={{ name: "", color: "#bae6fd", order: String(next) }} submitLabel={t.create} />
      </section>

      {elements.length === 0 ? (
        <p className="text-neutral-600">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {elements.map((element) => (
            <li key={element.id} className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4">
              <ElementForm
                action={saveElement.bind(null, element.id)}
                initial={{ name: element.name, color: element.color, order: String(element.order) }}
                submitLabel={t.save}
              />
              <RowButton action={deleteElement.bind(null, element.id)} label={t.delete} confirm={t.confirmDelete} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

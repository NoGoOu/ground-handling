import Link from "next/link";
import { loadSetup } from "@/lib/data/rule-setup";
import { messages } from "@/lib/messages";
import { canManageAirlines } from "@/lib/permissions";
import { cellsOf, COLUMNS } from "@/lib/rule-sheets/columns";
import { isForAll } from "@/lib/rule-sheets/setup";
import { requireCapability } from "@/lib/session";

const t = messages.airlineForm;

export default async function AirlinesPage() {
  await requireCapability(canManageAirlines);
  const { setup } = await loadSetup();
  const columns = COLUMNS.airlines.filter((column) => !column.info);
  /** The task types that have a rule for the airline; "*" marks the primary one. */
  const taskTypesOf = (code: string) => {
    const rules = setup.rules.filter((rule) => rule.active && (isForAll(rule) ? !rule.except.includes(code) : rule.airlines.includes(code)));
    return [...new Set(rules.map((rule) => rule.taskType))].map((type) => `${type}${rules.some((r) => r.taskType === type && r.isPrimary) ? "*" : ""}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin" className="self-start text-sm text-sky-700 hover:underline">
        {messages.admin.back}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <Link href="/admin/airlines/new" className="btn btn-primary">
          {t.newAirline}
        </Link>
      </div>
      {setup.airlines.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-neutral-600">{t.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600 uppercase">
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className="px-3 py-2">
                    {column.header}
                  </th>
                ))}
                <th className="px-3 py-2">{t.taskTypes}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {setup.airlines.map((airline) => {
                const cells = cellsOf("airlines", airline);
                return (
                  <tr key={airline.id} className={airline.handling === "NO" ? "text-neutral-500" : undefined}>
                    {columns.map((column) => (
                      <td key={column.key} className="px-3 py-2">
                        {column.key === "name" ? (
                          <Link href={`/admin/airlines/${airline.id}`} className="font-medium text-sky-700 hover:underline">
                            {airline.name}
                          </Link>
                        ) : (
                          cells[column.key]
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-2 font-mono text-xs">{taskTypesOf(airline.code).join(", ") || t.noTaskTypes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

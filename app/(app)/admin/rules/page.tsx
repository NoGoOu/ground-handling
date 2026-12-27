import Link from "next/link";
import { loadSetup } from "@/lib/data/rule-setup";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageAirlines } from "@/lib/permissions";
import { cellsOf, COLUMNS, keyOf } from "@/lib/rule-sheets/columns";
import { checkSetup, problemText, refOf, setsByName, type EditableSheet } from "@/lib/rule-sheets/setup";
import { requireCapability } from "@/lib/session";
import { importRules } from "./actions";
import { ExcelForm, Problems } from "./forms";

const t = messages.ruleSheets;

function Section({ sheet, children }: { sheet: keyof typeof t.sheetHints; children: React.ReactNode }) {
  return (
    <section id={sheet} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t.sheets[sheet]}</h2>
        <Link href={`/admin/rules/${sheet}`} className="btn btn-secondary">
          {t.add}
        </Link>
      </div>
      <p className="max-w-3xl text-sm text-neutral-600">{t.sheetHints[sheet]}</p>
      {children}
    </section>
  );
}

function Rows({ sheet, rows }: { sheet: EditableSheet; rows: readonly object[] }) {
  if (rows.length === 0) return <p className="text-sm text-neutral-600">{t.empty}</p>;
  const columns = COLUMNS[sheet].filter((column) => !column.info);
  const name = sheet === "rules" ? "name" : columns[0].key;
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600">
          <tr>
            {sheet === "times" && <th className="px-3 py-2" />}
            {columns.map((column) => (
              <th key={column.key} className="px-3 py-2">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {rows.map((row) => {
            const cells = cellsOf(sheet, row);
            return (
              <tr key={refOf(sheet, row)} className={(row as { active?: boolean }).active === false ? "text-neutral-400" : undefined}>
                {sheet === "times" && (
                  <td className="px-3 py-2">
                    <Link href={`/admin/rules/timeline/${refOf(sheet, row)}`} aria-label={`${messages.timeline.title}: ${keyOf(sheet, row)}`} className="btn btn-secondary px-2 py-1">
                      {messages.timeline.title}
                    </Link>
                  </td>
                )}
                {columns.map((column) => (
                  <td key={column.key} className="px-3 py-2 whitespace-nowrap">
                    {column.key === name ? (
                      <Link
                        href={`/admin/rules/${sheet}?row=${encodeURIComponent(refOf(sheet, row))}`}
                        aria-label={`${t.edit}: ${keyOf(sheet, row)}`}
                        className="font-medium text-sky-700 hover:underline"
                      >
                        {cells[column.key]}
                      </Link>
                    ) : (
                      cells[column.key]
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function RulesPage() {
  await requireCapability(canManageAirlines);
  const { setup, qualifications } = await loadSetup();
  const { errors, warnings } = checkSetup(setup, new Set(qualifications.keys()));
  const sets = [...setsByName(setup.sets)];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin" className="self-start text-sm text-sky-700 hover:underline">
        {messages.admin.back}
      </Link>
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <p className="max-w-3xl text-sm text-neutral-600">{t.intro}</p>
      <Problems errors={errors.map(problemText)} warnings={warnings.map(problemText)} />

      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="text-base font-semibold">{t.excel.title}</h2>
        <p className="max-w-3xl text-sm text-neutral-600">{t.excel.hint}</p>
        <a href="/api/rule-setup" download className="btn btn-secondary self-start">
          {t.excel.download}
        </a>
        <ExcelForm action={importRules} />
      </section>

      <Section sheet="rules">
        <Rows sheet="rules" rows={setup.rules} />
      </Section>
      <Section sheet="times">
        <Rows sheet="times" rows={setup.times} />
        <Link href="/admin/segment-elements" className="self-start text-sm text-sky-700 hover:underline">
          {messages.timeline.elements.link}
        </Link>
      </Section>
      <Section sheet="sets">
        {sets.length === 0 ? (
          <p className="text-sm text-neutral-600">{t.empty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sets.map(([name, items]) => (
              <li key={name} className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm">
                <Link href={`/admin/rules/sets?row=${encodeURIComponent(name)}`} className="font-medium text-sky-700 hover:underline">
                  {name}
                </Link>
                <span className="ml-2 text-neutral-600">
                  {fmt(t.milestoneCount, { count: items.length })}: <span className="font-mono text-xs">{items.map((item) => item.code).join(", ")}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section sheet="stands">
        <Rows sheet="stands" rows={setup.stands} />
      </Section>
      <Section sheet="aircraftTypes">
        <Rows sheet="aircraftTypes" rows={setup.aircraftTypes} />
      </Section>
    </div>
  );
}

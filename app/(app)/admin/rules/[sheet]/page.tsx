import Link from "next/link";
import { notFound } from "next/navigation";
import { loadSetup } from "@/lib/data/rule-setup";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageAirlines } from "@/lib/permissions";
import { refOf } from "@/lib/rule-sheets/setup";
import { requireCapability } from "@/lib/session";
import { deleteRow, saveRow, saveSet } from "../actions";
import { lookupsOf, newValues, setRows, valuesOf } from "../form-data";
import { RowForm, SetForm } from "../forms";

const t = messages.ruleSheets;
const SHEETS = ["rules", "times", "stands", "aircraftTypes", "sets"] as const;

/** One row of a sheet, or one milestone set; a new one without `row`. */
export default async function RuleRowPage(props: PageProps<"/admin/rules/[sheet]">) {
  await requireCapability(canManageAirlines);
  const [{ sheet: param }, { row: ref }] = await Promise.all([props.params, props.searchParams]);
  const sheet = SHEETS.find((s) => s === param);
  if (!sheet || Array.isArray(ref)) notFound();
  const { setup } = await loadSetup();
  const back = `/admin/rules#${sheet}`;

  const form = () => {
    const remove = ref === undefined ? undefined : deleteRow.bind(null, sheet, ref);
    if (sheet === "sets") {
      if (ref !== undefined && !setup.sets.some((row) => row.set === ref)) notFound();
      return <SetForm action={saveSet.bind(null, ref ?? null)} remove={remove} name={ref ?? ""} rows={setRows(setup, ref ?? null)} back={back} />;
    }
    const row = ref === undefined ? null : (setup[sheet] as object[]).find((r) => refOf(sheet, r) === ref);
    if (row === undefined) notFound();
    return (
      <RowForm
        sheet={sheet}
        action={saveRow.bind(null, sheet, ref ?? null)}
        remove={remove}
        values={row ? valuesOf(sheet, row) : newValues(sheet, setup)}
        lookups={lookupsOf(setup)}
        back={back}
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Link href={back} className="self-start text-sm text-sky-700 hover:underline">
        {t.back}
      </Link>
      <h1 className="text-2xl font-bold">{fmt(ref === undefined ? t.newTitle : t.editTitle, { sheet: t.sheets[sheet] })}</h1>
      <p className="max-w-3xl text-sm text-neutral-600">{t.sheetHints[sheet]}</p>
      {form()}
    </div>
  );
}

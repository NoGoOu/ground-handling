import Link from "next/link";
import { RowButton } from "@/components/row-button";
import { getRosterSettings, listCalendarDays } from "@/lib/data/roster-settings";
import { messages } from "@/lib/messages";
import { canPlan } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { addCalendarDayAction, removeCalendarDayAction, saveSettingsAction } from "./actions";
import { CalendarDayForm, RosterSettingsForm } from "./settings-forms";

const t = messages.rosterMaker.settings;

export default async function RosterSettingsPage() {
  await requireCapability(canPlan);
  const [{ settings }, days] = await Promise.all([getRosterSettings(), listCalendarDays()]);
  return (
    <div className="flex flex-col gap-4">
      <Link href="/planning/roster" className="self-start text-sm text-sky-700 hover:underline">
        {messages.rosterMaker.backToMonth}
      </Link>
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <p className="max-w-3xl text-sm text-neutral-600">{t.intro}</p>
      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <RosterSettingsForm action={saveSettingsAction} initial={settings} />
      </section>
      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">{t.calendar}</h2>
          <p className="text-sm text-neutral-600">{t.calendarHint}</p>
        </div>
        {days.length === 0 ? (
          <p className="text-sm text-neutral-600">{t.calendarEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {days.map((day) => (
              <li key={day.date} className="flex flex-wrap items-center gap-3">
                <span className="tabular-nums">{day.date}</span>
                <span>{t.kinds[day.kind]}</span>
                <span className="text-neutral-600">{day.name}</span>
                <RowButton action={removeCalendarDayAction.bind(null, day.date)} label={t.remove} />
              </li>
            ))}
          </ul>
        )}
        <CalendarDayForm action={addCalendarDayAction} />
      </section>
    </div>
  );
}

import Link from "next/link";
import { DateNav } from "@/components/date-nav";
import { listAdHocTasks } from "@/lib/data/adhoc";
import { getDispatchState } from "@/lib/data/dispatch";
import { messages } from "@/lib/messages";
import { canManageAdHoc, canOpenAdHoc } from "@/lib/permissions";
import { dateParam } from "@/lib/search-params";
import { requireCapability } from "@/lib/session";
import { localDayRange, toLocalDate } from "@/lib/time";
import { AdHocList } from "./ad-hoc-list";

const t = messages.adHoc;

export default async function AdHocPage(props: PageProps<"/ad-hoc">) {
  const user = await requireCapability(canOpenAdHoc);
  const date = dateParam((await props.searchParams).date);
  const [tasks, { lastOpen }] = await Promise.all([listAdHocTasks(localDayRange(date)), getDispatchState()]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-neutral-600">{t.hint}</p>
        </div>
        {canManageAdHoc(user) && (
          <Link href={`/ad-hoc/new?date=${date}`} className="btn btn-primary">
            {t.create}
          </Link>
        )}
      </div>
      <DateNav basePath="/ad-hoc" date={date} today={toLocalDate(new Date())} />
      <AdHocList tasks={tasks} day={date} open={lastOpen} />
    </div>
  );
}

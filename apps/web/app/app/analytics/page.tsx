import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getAnalytics, getBranches } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { djangoFetch, DjangoError } from "@/lib/django";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { Platform5Analytics } from "@/components/analytics/platform5-analytics";
import { analyticsSearch, type AnalyticsReport } from "@/lib/platform5-analytics";

export const metadata = { title: "Аналитика" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const s = await requireSession();
  if (!["owner","admin"].includes(s.member.role)) redirect("/app");
  const userFilters = await searchParams;
  if (isDjango) {
    let report: AnalyticsReport;
    try {
      report=await djangoFetch<AnalyticsReport>(`/platform-management/analytics/?${analyticsSearch(userFilters)}`,{companyId:s.companyId});
    } catch(e) {
      if (!(e instanceof DjangoError) || ![400,404].includes(e.status)) throw e;
      return <section className="space-y-3 p-4"><h1 className="font-display text-xl">Аналитика</h1>
        <p role="alert" className="text-sm text-danger">{e.message}</p>
        <Link href="/app/analytics" className="text-sm underline">Сбросить фильтры и сформировать заново</Link>
      </section>;
    }
    return <Platform5Analytics report={report} scope={s.companyId + ":" + s.member.id}/>;
  }
  const days = userFilters.days === "7" ? 7 : 30;
  const [data,branches] = await Promise.all([getAnalytics(s,days),getBranches(s)]);
  return <AnalyticsView data={data} days={days} branches={branches.map(b=>({id:b.id,name:b.name}))}/>;
}

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getAnalytics, getBranches } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { djangoRead } from "@/lib/django";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.analytics");

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const days = (await searchParams).days === "7" ? 7 : 30;
  // These authenticated Django reads can run alongside the session lookup.
  const pending = isDjango ? Promise.all([
    djangoRead<Awaited<ReturnType<typeof getAnalytics>>>("getAnalytics", undefined, days),
    djangoRead<Awaited<ReturnType<typeof getBranches>>>("getBranches"),
  ]) : null;
  const [sessionResult, dataResult] = await Promise.allSettled([requireSession(), pending]);
  if (sessionResult.status === "rejected") throw sessionResult.reason;
  const s = sessionResult.value;
  if (s.member.role === "accountant" || s.member.role === "staff") redirect("/app");
  if (dataResult.status === "rejected") throw dataResult.reason;
  const [data, branches] = dataResult.value ?? await Promise.all([getAnalytics(s, days), getBranches(s)]);
  return <AnalyticsView data={data} days={days} branches={branches.map((b) => ({ id: b.id, name: b.name }))} />;
}

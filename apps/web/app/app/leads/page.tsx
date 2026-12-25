import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { listLeads, getMembers, isDisabledInMvp } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { djangoRead } from "@/lib/django";
import { LeadsView } from "@/components/leads/leads-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.leads");

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  // Django already checks the bearer token on each read. Start the independent
  // reads while the session lookup is in flight, then apply the page role check.
  const pending = isDjango ? Promise.all([
    djangoRead<Awaited<ReturnType<typeof listLeads>>>("listLeads"),
    djangoRead<Awaited<ReturnType<typeof getMembers>>>("getMembers"),
  ]) : null;
  const [sessionResult, dataResult] = await Promise.allSettled([requireSession(), pending]);
  if (sessionResult.status === "rejected") throw sessionResult.reason;
  const s = sessionResult.value;
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  if (dataResult.status === "rejected") throw dataResult.reason;
  const [leads, all] = dataResult.value ?? await Promise.all([listLeads(s), getMembers(s)]);
  const members = all.filter((m) => m.role !== "accountant" && !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name }));
  return <LeadsView leads={leads} members={members} me={s.userId} role={s.member.role}
    canBook={(s.member.role === "owner" || s.member.role === "admin") && !isDisabledInMvp("calendar")} initial={{ view: sp.view, open: sp.open, status: sp.status, create: sp.create }} />;
}

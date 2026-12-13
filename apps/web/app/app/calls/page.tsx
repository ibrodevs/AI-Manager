import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { listCalls, getBranches, getNumbers, getCompany } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { PhoneWorkspace } from "@/components/communications/phone-workspace";
import { phoneJournal } from "@/lib/phone-actions";
import { CallsView } from "@/components/calls/calls-view";

export const metadata = { title: "Звонки" };

export default async function CallsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  if (isDjango) {
    const [journal, branches, company] = await Promise.all([phoneJournal(),getBranches(s),getCompany(s)]);
    if (!journal.ok) return <section className="p-4"><h1>Звонки</h1><p role="alert">{journal.error}</p></section>;
    return <PhoneWorkspace key={`${s.companyId}:${s.userId}:${s.member.role}`} companyId={s.companyId} initial={journal.data} open={sp.open} branches={branches.map((b)=>({id:b.id,name:b.name}))} owner={s.member.role==="owner"} zone={company.timezone}/>;
  }
  const [calls, branches, numbers, company] = await Promise.all([listCalls(s), getBranches(s), getNumbers(s), getCompany(s)]);
  return (
    <CallsView calls={calls} branches={branches.map((b) => ({ id: b.id, name: b.name }))} numbers={numbers.map((n) => ({ id: n.id, e164: n.e164 }))}
      initial={{ view: sp.view, open: sp.open, outcome: sp.outcome, hour: sp.hour }} tz={company.timezone} />
  );
}

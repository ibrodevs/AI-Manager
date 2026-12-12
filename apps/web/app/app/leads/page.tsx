import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { listLeads, getMembers } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { DjangoError } from "@/lib/django";
import { CRMLeads } from "@/components/business/crm";
import { crmFetch, crmQuery, validCRMId } from "@/lib/business-crm";
import type { Assignee, Contact, CRMStage, CRMTransitions, Lead, LeadDetail, Page } from "@/lib/business-crm-types";
import { LeadsView } from "@/components/leads/leads-view";

export const metadata = { title: "Заявки" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant") redirect("/app/billing");
  const q = await searchParams;
  if (isDjango) {
    const selectedContact = validCRMId(q.contact) ? q.contact : undefined;
    const selectedLead = validCRMId(q.open) ? q.open : undefined;
    const optional = (err: unknown) => {
      if (err instanceof DjangoError && err.status === 404) return null;
      throw err;
    };
    const [page, options, workflow, selected, people, linked] = await Promise.all([
      crmFetch<Page<Lead>>("leads/?"+crmQuery(q)), crmFetch<{items:Assignee[]}>("assignees/"),
      crmFetch<{labels:Record<CRMStage,string>;transitions:CRMTransitions}>("statuses/"),
      selectedLead ? crmFetch<LeadDetail>(`leads/${selectedLead}/`).catch(optional) : null,
      crmFetch<Page<Contact>>("contacts/?limit=100"),
      selectedContact ? crmFetch<Contact>(`contacts/${selectedContact}/`).catch(optional) : null,
    ]);
    const choices = new Map(people.results.map(p => [p.id, p]));
    for (const person of [linked, selected?.contact]) if (person) choices.set(person.id, person);
    return <CRMLeads page={page} selected={selected} people={options.items} contacts={[...choices.values()]} role={s.member.role} me={s.userId} labels={workflow.labels} transitions={workflow.transitions} q={q}/>;
  }
  const sp = q;
  const [leads, all] = await Promise.all([listLeads(s), getMembers(s)]);
  const members = all.filter((m) => m.role !== "accountant" && !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name }));
  return <LeadsView leads={leads} members={members} me={s.userId} role={s.member.role} initial={{ view: sp.view, open: sp.open, status: sp.status, create: sp.create }} />;
}

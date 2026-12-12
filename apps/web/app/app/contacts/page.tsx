import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listContacts } from "@/lib/data/repo";
import { isDjango, isSupabase } from "@/lib/env";
import { CRMContacts } from "@/components/business/crm";
import { crmFetch, crmQuery, validCRMId } from "@/lib/business-crm";
import { DjangoError } from "@/lib/django";
import type { Assignee, Contact, ContactDetail, ContactHistory, Page } from "@/lib/business-crm-types";
import { ContactsView } from "@/components/contacts/contacts-view";

export const metadata = { title: "Контакты" };

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  if (isDjango) {
    const role = s.member.role;
    const [page, options, selected] = await Promise.all([
      crmFetch<Page<Contact>>("contacts/?"+crmQuery(sp)), crmFetch<{items:Assignee[]}>("assignees/"),
      validCRMId(sp.open) ? crmFetch<ContactDetail>(`contacts/${sp.open}/`).catch(err => {
        if (err instanceof DjangoError && err.status === 404) return null;
        throw err;
      }) : null,
    ]);
    const historyQuery = new URLSearchParams({kind:sp.historyKind||"",offset:/^\d{1,5}$/.test(sp.historyOffset||"")?sp.historyOffset!:"0",limit:"25"});
    const history = selected && ["leads","calls","conversations","appointments","messages"].includes(sp.historyKind||"")
      ? await crmFetch<Page<ContactHistory>>(`contacts/${selected.id}/history/?${historyQuery}`) : null;
    return <CRMContacts page={page} selected={selected} history={history} people={options.items} role={role} me={s.userId} q={sp}/>;
  }
  return <ContactsView contacts={await listContacts(s)} canEdit={s.member.role === "owner" || s.member.role === "admin"} canErase={can(s.member.role, "export_delete")} canMerge={!isSupabase && s.member.role === "owner"} open={sp.open} />;
}

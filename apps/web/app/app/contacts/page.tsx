import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isDisabledInMvp, listContacts } from "@/lib/data/repo";
import { isSupabase } from "@/lib/env";
import { ContactsView } from "@/components/contacts/contacts-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.contacts");

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  const canEdit = s.member.role === "owner" || s.member.role === "admin";
  return <ContactsView contacts={await listContacts(s)} canEdit={canEdit} canBook={canEdit && !isDisabledInMvp("calendar")} canErase={can(s.member.role, "export_delete")} canMerge={!isSupabase && s.member.role === "owner"} open={sp.open} />;
}

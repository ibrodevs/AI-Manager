import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { getCompany, getCalendar, getContact, getLead } from "@/lib/data/repo";
import { CalendarView, type BookingPrefill } from "@/components/calendar/calendar-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.calendar");

/** «Записать» из заявки (?lead=) или контакта (?contact=): форма открывается уже с клиентом */
async function prefillFrom(s: Awaited<ReturnType<typeof requireSession>>, lead?: string, contact?: string): Promise<BookingPrefill | undefined> {
  if (lead) {
    const l = (await getLead(s, lead))?.lead;
    if (!l) return undefined;
    const time = l.payload.preferred_time;
    return { contactName: l.contactName, contactPhone: l.contactPhone, service: l.payload.service || l.title, note: `#${l.number} ${l.title}${time && !l.title.includes(time) ? `, ${time}` : ""}` };
  }
  if (!contact) return undefined;
  const c = (await getContact(s, contact))?.contact;
  return c && { contactName: c.name, contactPhone: c.phone };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (isDisabledInMvp("calendar")) return <MvpDisabled />;
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  const canEdit = s.member.role === "owner" || s.member.role === "admin";
  const [data, company, prefill] = await Promise.all([getCalendar(s), getCompany(s), canEdit ? prefillFrom(s, sp.lead, sp.contact).catch(() => undefined) : undefined]);
  return <CalendarView data={data} timezone={company.timezone} canManageResources={s.member.role === "owner"} canEdit={canEdit} prefill={prefill} />;
}

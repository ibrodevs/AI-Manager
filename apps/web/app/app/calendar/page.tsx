import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { getCompany, getCalendar } from "@/lib/data/repo";
import { CalendarView } from "@/components/calendar/calendar-view";

export const metadata = { title: "Календарь" };

export default async function CalendarPage() {
  const s = await requireSession();
  if (isDisabledInMvp("calendar")) return <MvpDisabled />;
  if (s.member.role === "accountant") redirect("/app/billing");
  const [data, company] = await Promise.all([getCalendar(s), getCompany(s)]);
  return <CalendarView data={data} timezone={company.timezone} canManageResources={s.member.role === "owner"} canEdit={s.member.role === "owner" || s.member.role === "admin"} />;
}

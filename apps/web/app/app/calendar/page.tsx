import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { getCompany, getCalendar } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { ScheduleBooking } from "@/components/calendar/schedule-booking";
import { CalendarView } from "@/components/calendar/calendar-view";

export const metadata = { title: "Календарь" };

export default async function CalendarPage() {
  const s = await requireSession();
  if (isDisabledInMvp("calendar")) return <MvpDisabled />;
  if (s.member.role === "accountant") redirect("/app/billing");
  const [data, company] = await Promise.all([getCalendar(s), getCompany(s)]);
  return <div className="flex min-h-0 flex-1 flex-col gap-3">
    {isDjango && <details className="mx-3 mt-2 max-h-[55%] shrink-0 overflow-auto">
      <summary className="cursor-pointer py-2 text-sm font-medium">Расписание и запись клиента</summary>
      <ScheduleBooking timezone={company.timezone} canWrite={s.member.role === "owner" || s.member.role === "admin"} canManage={s.member.role === "owner"} />
    </details>}
    <CalendarView legacyTickets={!isDjango} showClinic={isDjango && ["clinic", "polyclinic"].includes(company.sphere) && ["owner", "admin"].includes(s.member.role)} data={{ ...data, hours: "hours" in company ? company.hours : undefined }} timezone={company.timezone} canManageResources={s.member.role === "owner"} canEdit={s.member.role === "owner" || s.member.role === "admin"} />
  </div>;
}

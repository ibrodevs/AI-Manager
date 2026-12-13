import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDjango } from "@/lib/env";
import { readNotificationPage } from "@/lib/communication-notification-actions";
import { CommunicationNotifications } from "@/components/notifications/communication-notifications";

export const metadata = { title:"Уведомления" };
export default async function NotificationsPage() {
  if (!isDjango) redirect("/app");
  const session=await requireSession();
  const data=await readNotificationPage(session.companyId);
  if (!data.ok) return <p role="alert" className="p-5">{data.error}</p>;
  return <CommunicationNotifications key={session.companyId} companyId={session.companyId} initial={data}/>;
}

import { redirect, notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDjango } from "@/lib/env";
import { djangoFetch } from "@/lib/django";
import type { WidgetAdminData } from "@/lib/widget-owner-actions";
import { WidgetSettingsView } from "@/components/communications/widget-settings-view";

export const metadata = { title: "Чат-виджет компании" };

export default async function WidgetSettings() {
  if (!isDjango) notFound();
  const s = await requireSession();
  if (!["owner","admin"].includes(s.member.role)) redirect("/app");
  const widget = await djangoFetch<WidgetAdminData>("/communications/widget/settings/", { companyId:s.companyId });
  return <WidgetSettingsView key={s.companyId} company={s.companyId} widget={widget} owner={s.member.role==="owner"} />;
}

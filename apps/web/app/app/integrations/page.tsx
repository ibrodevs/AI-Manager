import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { isDjango } from "@/lib/env";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { can } from "@/lib/permissions";
import { getIntegrations } from "@/lib/data/repo";
import { IntegrationsView } from "@/components/integrations/integrations-view";

export const metadata = { title: "Каналы и интеграции" };

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (isDisabledInMvp("integrations")) return <MvpDisabled />;
  if (s.member.role === "accountant" || s.member.role === "staff") redirect("/app");
  const [items, params, t, sync] = await Promise.all([getIntegrations(s).catch(() => null), searchParams, getTranslations("integrations"), getTranslations("sync")]);
  if (!items) return <section className="p-6" role="alert"><h1 className="text-lg font-medium">{t("title")}</h1><p className="mt-3 text-sm">{t("loadError")}</p><Link className="mt-3 inline-block underline" href="/app/integrations">{t("retryLoad")}</Link></section>;
  return <>{isDjango && <nav aria-label={sync("navigation")} className="flex flex-wrap gap-4 px-6 py-3 text-sm">
    <Link className="underline" href="/app/integrations/channels">{sync("channels")}</Link>
    <Link className="underline" href="/app/integrations/sync">{sync("title")}</Link>
    <Link className="underline" href="/app/widget-settings">{sync("widget")}</Link>
  </nav>}<IntegrationsView items={items} openKey={params.open}
    canManage={can(s.member.role, "manage_integrations", s.member.permissions)} /></>;
}

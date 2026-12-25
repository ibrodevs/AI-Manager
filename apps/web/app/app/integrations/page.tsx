import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { can } from "@/lib/permissions";
import { getIntegrations, getVoiceStatus } from "@/lib/data/repo";
import { VoiceStatusPanel } from "@/components/integrations/voice-status";
import { IntegrationsView } from "@/components/integrations/integrations-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.integrations");

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (isDisabledInMvp("integrations")) return <MvpDisabled />;
  if (s.member.role === "accountant" || s.member.role === "staff") redirect("/app");
  const [items, voice, params, t] = await Promise.all([getIntegrations(s).catch(() => null), getVoiceStatus().catch(() => null), searchParams, getTranslations("integrations")]);
  if (!items) return <main className="p-6" role="alert"><h1 className="text-lg font-medium">{t("title")}</h1><p className="mt-3 text-sm">{t("loadError")}</p><Link className="mt-3 inline-block underline" href="/app/integrations">{t("retryLoad")}</Link></main>;
  return <IntegrationsView items={items} voice={voice && <VoiceStatusPanel initial={voice} />} openKey={params.open}
    canManage={can(s.member.role, "manage_integrations", s.member.permissions)} />;
}

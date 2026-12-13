import { getTranslations } from "next-intl/server";
import { controlAccess } from "@/lib/platform-management";
import { IncidentSettings } from "@/components/platform5/incident-settings";

export async function generateMetadata() {
  return { title: (await getTranslations("incidentSettings"))("title") };
}

export default async function Page() {
  const [access, t] = await Promise.all([controlAccess(), getTranslations("incidentSettings")]);
  if (access.state !== "ready" || !access.identity.capabilities.includes("settings.inspect")) {
    return <p role="alert">{t(access.state === "unavailable" ? "loadFailed" : "denied")}</p>;
  }
  return <section className="max-w-3xl space-y-4 [overflow-wrap:anywhere]">
    <h1 className="font-display text-3xl">{t("title")}</h1>
    <p className="text-sm text-fg-muted">{t("intro")}</p>
    <IncidentSettings allowedToManage={access.identity.capabilities.includes("settings.manage")} />
  </section>;
}

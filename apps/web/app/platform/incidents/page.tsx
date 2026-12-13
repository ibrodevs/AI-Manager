import { getTranslations } from "next-intl/server";
import { controlAccess } from "@/lib/platform-management";
import { IncidentWorkspace } from "@/components/platform5/incident-workspace";

export async function generateMetadata() {
  return { title: (await getTranslations("platformIncidents"))("title") };
}

export default async function Page() {
  const access = await controlAccess();
  const t = await getTranslations("platformIncidents");
  if (access.state !== "ready" || !access.identity.capabilities.includes("incidents.inspect")) {
    return <p role="alert">{t(access.state === "unavailable" ? "unavailable" : "denied")}</p>;
  }
  return <section className="space-y-4 [overflow-wrap:anywhere]">
    <h1 className="font-display text-3xl">{t("title")}</h1>
    <p className="text-sm text-fg-muted">{t("intro")}</p>
    <IncidentWorkspace allowedToManage={access.identity.capabilities.includes("incidents.manage")} />
  </section>;
}

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { isDjango } from "@/lib/env";
import { syncCatalog } from "@/lib/sync-actions";
import { SyncPanel } from "@/components/communications/sync-panel";

export default async function SyncPage() {
  const session = await requireSession();
  if (!isDjango || !["admin", "owner"].includes(session.member.role)) redirect("/app");
  const scope = session.companyId + ":" + session.member.id;
  const [result, t] = await Promise.all([syncCatalog(scope), getTranslations("sync")]);
  return <section className="mx-auto grid w-full min-w-0 max-w-3xl grid-cols-1 gap-4 p-4 sm:p-6">
    <h1 className="text-2xl font-semibold">{t("title")}</h1>
    {result.ok ? <SyncPanel key={scope} scope={scope} initial={result.data} /> :
      <p role="alert">{t("error." + result.error)} <Link className="underline" href="/app/integrations/sync">{t("reload")}</Link></p>}
  </section>;
}

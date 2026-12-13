import { IntakeSection, MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("demoWeb");
  return publicMetadata(t("pageTitle"), t("pageIntro"), "/demo");
}

export default async function Demo() {
  const t = await getTranslations("demoWeb");
  return <MarketingPage title={t("pageTitle")} intro={t("pageIntro")}>
    <div className="mt-8"><PublicLink href="/demo/web">{t("open")}</PublicLink></div>
    <section aria-labelledby="voice-title" className="mt-8 max-w-xl rounded-xl border border-white/20 p-5">
      <h2 id="voice-title" className="text-xl font-semibold">{t("voiceTitle")}</h2>
      <p id="voice-notice" className="my-3 text-white/80">{t("voiceNotice")}</p>
      <button type="button" disabled aria-describedby="voice-notice" className="min-h-11 max-w-full rounded-full border border-white/25 px-4 text-white/75">{t("voiceStart")}</button>
    </section>
    {process.env.MARKETING_APPROVED_RECORDINGS === "1" && <div className="mt-5"><PublicLink href="/demo/examples">{t("recordings")}</PublicLink></div>}
    <IntakeSection source="demo" />
  </MarketingPage>;
}

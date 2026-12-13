import { DemoResult } from "@/components/demonstration/result";
import { MarketingPage } from "@/components/public/marketing-page";
import type { Metadata } from "next";

import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("demoWeb");
  return {
  title: t("resultTitle"),
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
  };
}
export default async function Page() {
  const t = await getTranslations("demoWeb");
  return <MarketingPage title={t("resultTitle")}><DemoResult /></MarketingPage>;
}

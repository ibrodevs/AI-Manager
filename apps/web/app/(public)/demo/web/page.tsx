import { DemoExperience } from "@/components/demonstration/demo-experience";
import { MarketingPage, publicMetadata } from "@/components/public/marketing-page";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("demoWeb");
  return publicMetadata(t("title"), t("intro"), "/demo/web", false);
}
export default async function Page() {
  const t = await getTranslations("demoWeb");
  return <MarketingPage title={t("title")} intro={t("intro")}><DemoExperience /></MarketingPage>;
}

import { IntakeSection, MarketingPage, publicMetadata } from "@/components/public/marketing-page";
import { PublishedPlanCatalog } from "@/components/public/published-plan-catalog";

const intro = "Каталог опубликованных тарифов. Оплата на сайте не подключена.";
export const metadata = publicMetadata("Тарифы", intro, "/pricing");

export default function Pricing() {
  return <MarketingPage title="Тарифы" intro={intro}><PublishedPlanCatalog /><IntakeSection source="pricing" /></MarketingPage>;
}

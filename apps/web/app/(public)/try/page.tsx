import { IntakeSection, MarketingPage, publicMetadata } from "@/components/public/marketing-page";

const intro = "Обсудите, как настроить записи, заявки и расписание под вашу команду. Подготовка голосового примера по ссылке пока недоступна.";
export const metadata = publicMetadata("Ваш бизнес", intro, "/try");

export default function Try() {
  return <MarketingPage title="Ваш бизнес" intro={intro}><IntakeSection source="business" /></MarketingPage>;
}

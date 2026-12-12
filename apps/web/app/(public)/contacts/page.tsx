import { IntakeSection, MarketingPage, publicMetadata } from "@/components/public/marketing-page";

const intro = "Оставьте запрос, если приём обращений открыт. Утверждённый публичный телефон или email пока не опубликованы.";
export const metadata = publicMetadata("Контакты", intro, "/contacts");

export default function Contacts() {
  return <MarketingPage title="Контакты" intro={intro}><IntakeSection source="contacts" /></MarketingPage>;
}

import { DemoExperience } from "@/components/demonstration/demo-experience";
import { MarketingPage, publicMetadata } from "@/components/public/marketing-page";

const intro = "Выберите вымышленный бизнес, создайте тестовую заявку и запись и посмотрите результат. Мы не звоним, не отправляем сообщения и не подключаем AI.";
export const metadata = publicMetadata("Интерактивное веб-демо", intro, "/demo/web", false);
export default function Page() {
  return <MarketingPage title="Интерактивное веб-демо" intro={intro}><DemoExperience /></MarketingPage>;
}

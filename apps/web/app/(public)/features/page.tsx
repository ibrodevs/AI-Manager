import { ContentCards, MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

const intro = "Рабочие инструменты для заявок, записей, сотрудников и базы знаний. Внешние подключения требуют отдельной настройки и проверки.";
export const metadata = publicMetadata("Возможности платформы", intro, "/features");

export default function Features() {
  return <MarketingPage title="Возможности платформы" intro={intro}>
    <ContentCards entries={[
      ["Заявки и общение", "Распределяйте обращения внутри команды; факт внешней доставки отображается отдельно."],
      ["Услуги и филиалы", "Ведите отдельные справочники и расписания с учётом ролей сотрудников."],
      ["Подготовка материалов", "Храните черновики, проверяйте изменения и утверждайте новую версию справки."],
      ["Поддержка", "Создавайте обращения и проверяйте историю ответов в кабинете."],
    ]} />
    <div className="mt-7"><PublicLink href="/industries">Примеры по отраслям</PublicLink></div>
  </MarketingPage>;
}

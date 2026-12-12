import { ContentCards, MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

const intro = "Примеры настройки кабинета для разных команд. Это сценарии, а не опубликованные кейсы клиентов.";
export const metadata = publicMetadata("Решения по отраслям", intro, "/industries");

export default function Industries() {
  return <MarketingPage title="Решения по сферам бизнеса" intro={intro}>
    <ContentCards entries={[
      ["Автосервисы", "Настройте список работ, свободные окна мастеров и заявки на обслуживание."],
      ["Салоны красоты", "Разделите расписание по мастерам, филиалам и длительности услуг."],
      ["Клиники и стоматологии", "Опишите правила записи и работы ресепшена. Платформа не заменяет диагностику или медицинские рекомендации."],
      ["Сервисные компании", "Ведите справочник услуг, распределяйте обращения и храните инструкции для сотрудников."],
    ]} />
    <div className="mt-7"><PublicLink href="/try">Обсудить ваш бизнес</PublicLink></div>
  </MarketingPage>;
}

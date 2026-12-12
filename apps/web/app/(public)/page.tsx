import { ContentCards, IntakeSection, MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";
import { PublishedPlanCatalog } from "@/components/public/published-plan-catalog";
import { UTM_KEYS } from "@/lib/marketing-constants";

const intro = "Платформа для работы с клиентами, заявками, календарём и командой. Возможности голосового AI и онлайн-оплата пока не подключены.";
export const metadata = publicMetadata("ALL-менеджер для бизнеса", intro, "/");

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const incoming = await searchParams;
  const campaign = new URLSearchParams(UTM_KEYS.flatMap((key) => {
    const value = incoming[key];
    return typeof value === "string" && value.trim() ? [[key, value.trim().slice(0, 180)]] : [];
  }));
  const demoHref = campaign.size ? `/demo?${campaign}` : "/demo";
  return <MarketingPage title="Клиенты, записи и команда в одном кабинете" intro={intro}>
    <div className="mt-6 flex flex-wrap gap-3"><PublicLink href="/features">Посмотреть возможности</PublicLink><PublicLink href={demoHref}>Запросить демонстрацию</PublicLink></div>
    <ContentCards entries={[
      ["CRM", "Ведите карточки клиентов, заявки и историю общения."],
      ["Календарь", "Настраивайте услуги, сотрудников и время записи."],
      ["База знаний", "Редактируйте рабочие материалы отдельно от опубликованной версии."],
    ]} />
    <section aria-labelledby="public-plan-heading" className="mt-10"><h2 id="public-plan-heading" className="text-2xl font-semibold">Публичные тарифы</h2><PublishedPlanCatalog /><PublicLink href="/pricing">Подробнее о тарифах</PublicLink></section>
    <IntakeSection source="home" />
  </MarketingPage>;
}

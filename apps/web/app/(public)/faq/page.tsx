import { MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

const intro = "Ответы о регистрации, тарифах, демонстрации и подключениях.";
export const metadata = publicMetadata("Частые вопросы", intro, "/faq");

const entries = [
  ["Можно ли оплатить подписку на сайте?", "Нет. Платёжная система и автоматические списания не подключены."],
  ["Где посмотреть цены?", "На странице тарифов показываются только утверждённые сведения из каталога. Без согласованной цены сумма не отображается."],
  ["Доступно ли голосовое демо?", "Нет. Можно проверить статус демонстрации и оставить запрос, если открыт приём обращений."],
  ["Почему не приходит код входа?", "Вход с одноразовым кодом и восстановление зависят от подключения соответствующего канала. Экран входа или восстановления сообщает, когда канал недоступен."],
] as const;

export default function Faq() {
  return <MarketingPage title="Частые вопросы" intro={intro}>
    <div className="mt-8 grid max-w-3xl gap-3">
      {entries.map(([question, answer]) => <details key={question} className="rounded-xl border border-white/20 px-5 py-3">
        <summary className="min-h-8 cursor-pointer font-medium focus-visible:outline focus-visible:outline-2">{question}</summary>
        <p className="mt-2 text-white/80">{answer}</p>
      </details>)}
    </div>
    <div className="mt-7"><PublicLink href="/contacts">Связаться с командой</PublicLink></div>
  </MarketingPage>;
}

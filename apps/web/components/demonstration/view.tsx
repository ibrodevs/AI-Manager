import type { DemoSession, Template } from "./contract";
import { box, dateLabel } from "./contract";

export const templateRole: Record<string, string> = {
  autoservice: "Автосервис", clinic: "Клиника", salon: "Салон красоты",
  dental: "Стоматология", polyclinic: "Поликлиника", general: "Универсальная роль",
};
export function TemplateView({ template }: { template: Template }) {
  return <section aria-label="Данные вымышленной компании" className={box}>
    <header>
      <h2 className="break-words text-xl font-semibold">{template.companyName}</h2>
      <p className="break-words">{template.description}</p>
      <p className="text-sm">Версия шаблона: {template.version}</p>
    </header>
    <dl className="grid gap-4 md:grid-cols-2">
      <div className="min-w-0"><dt className="font-semibold">Услуги</dt><dd className="break-words">{template.services.map(({ name }) => name).join(", ") || "Нет данных"}</dd></div>
      <div className="min-w-0"><dt className="font-semibold">Сотрудники</dt><dd className="break-words">{template.staff.map(({ name }) => name).join(", ") || "Нет данных"}</dd></div>
      <div className="min-w-0"><dt className="font-semibold">Пример цен, не тарифы ALL-менеджера</dt><dd>
        <ul className="list-inside list-disc break-words">{template.prices.map((item, i) => <li key={i}>{item.name}: {item.amount} {item.currency}</li>)}</ul>
      </dd></div>
      <div className="min-w-0"><dt className="font-semibold">График</dt><dd className="whitespace-pre-wrap break-words">{template.schedule || "Не указан"}</dd></div>
      <div className="min-w-0"><dt className="font-semibold">Правила записи</dt><dd className="whitespace-pre-wrap break-words">{template.bookingRules || "Не указаны"}</dd></div>
      <div className="min-w-0"><dt className="font-semibold">Настройки будущего ассистента</dt><dd className="break-words">{template.assistantSettings.greeting || "Нет приветствия"} · {template.assistantSettings.tone || "Стиль не указан"}</dd></div>
    </dl>
    <div><h3 className="font-semibold">Частые вопросы</h3>
      {template.faq.length ? <dl className="space-y-2">{template.faq.map(({ question, answer }, i) => <div className="break-words" key={i}><dt>{question}</dt><dd>{answer}</dd></div>)}</dl> : <p>Пока нет вопросов.</p>}
    </div>
  </section>;
}

export function DemoSummary({ session }: { session: DemoSession }) {
  return <section aria-label="Итог демосессии" className={box} data-testid="demo-summary">
    <h2 className="text-xl font-semibold">Итог демосессии</h2>
    <p className="break-words">Роль: {templateRole[session.role] || session.template.companyName}</p>
    <p data-testid="demo-lead">Демо-заявка: {session.lead ? "создана" : "не создана"}</p>
    <p className="break-words" data-testid="demo-booking">Демо-запись: {session.booking ? session.booking.label : "не создана"}</p>
    <p>Эти действия не меняют данные действующих компаний.</p>
    <h3 className="font-semibold">История сессии</h3>
    {session.history.length ? <ol className="list-inside list-decimal space-y-2 break-words">{session.history.map((event, i) =>
      <li key={i}><time dateTime={event.at}>{dateLabel(event.at)}</time> · {event.label}</li>)}</ol> : <p>Действий пока нет.</p>}
  </section>;
}

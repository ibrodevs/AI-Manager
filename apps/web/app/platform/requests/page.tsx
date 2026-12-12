import { notFound } from "next/navigation";
import Link from "next/link";
import { readMarketingRequests } from "@/lib/public-marketing-actions";
import { UTM_KEYS } from "@/lib/marketing-constants";

export const metadata = { title: "Публичные запросы", robots: { index: false, follow: false } };

const requests: Record<string, string> = { sales: "Обращение", demo: "Демонстрация", business: "Ваш бизнес" };
const sources: Record<string, string> = { home: "Главная", contacts: "Контакты", pricing: "Тарифы", demo: "Демо", business: "Ваш бизнес" };
const stamp = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bishkek" });

export default async function PublicRequestsPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { cursor } = await searchParams;
  const result = await readMarketingRequests(cursor);
  if (result.state === "denied") notFound();
  return <section lang="ru" className="mx-auto grid max-w-4xl gap-4 p-5">
    <Link href="/platform/access" className="w-fit underline">Доступ платформы</Link>
    <h1 className="text-3xl font-semibold">Публичные запросы</h1>
    <p className="text-sm text-fg-muted">Заявки сохранены в системе. Автоматические письма и сообщения не отправляются.</p>
    {result.state === "unavailable" ? <p role="status">Не удалось загрузить запросы. Попробуйте обновить страницу.</p> :
      !result.results.length ? <p>Нет сохранённых запросов.</p> :
        <ul className="grid gap-4">
          {result.results.map((item) => <li key={item.id} className="break-words rounded-lg border border-border p-4">
            <h2 className="text-xl font-medium">{item.name}</h2>
            <dl className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-[max-content_1fr]">
              <dt>Тип</dt><dd>{requests[item.kind] ?? "Запрос"}</dd>
              <dt>Источник формы</dt><dd>{sources[item.source] ?? "Не указан"}</dd>
              <dt>Email</dt><dd>{item.contactEmail}</dd>
              {item.companyName && <><dt>Компания</dt><dd>{item.companyName}</dd></>}
              <dt>Время (Бишкек)</dt><dd><time dateTime={item.createdAt}>{stamp.format(new Date(item.createdAt))}</time></dd>
              {UTM_KEYS.map((key) => item.utm[key] && <div key={key} className="contents"><dt>{key}</dt><dd>{item.utm[key]}</dd></div>)}
            </dl>
          </li>)}
        </ul>}
    {result.state === "ready" && result.nextCursor && <Link className="w-fit underline" href={`/platform/requests?${new URLSearchParams({ cursor: result.nextCursor })}`}>Следующие запросы</Link>}
  </section>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { aiGatewayStatus } from "@/lib/ai-gateway-status";
import { requireSession } from "@/lib/auth";
import { DjangoError, djangoFetch } from "@/lib/django";
import { isDjango } from "@/lib/env";

export const metadata = { title: "Шлюз ассистента", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const labels = { succeeded: "Выполнено", replayed: "Повтор без нового действия", rejected: "Отклонено" };
const formatTime = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bishkek" });

export default async function GatewayPage() {
  if (!isDjango) notFound();
  const session = await requireSession();
  if (session.member.role !== "owner" || session.supportMode) notFound();

  let result;
  try {
    const response = await djangoFetch<unknown>("/ai-gateway/status/", { companyId: session.companyId });
    const parsed = aiGatewayStatus.safeParse(response);
    if (parsed.success) result = parsed.data;
  } catch (error) {
    if (error instanceof DjangoError && [401, 403, 404].includes(error.status)) notFound();
  }

  return <section lang="ru" className="min-w-0 space-y-5 overflow-y-auto p-4 sm:p-6">
    <Link href="/app/assistant" className="inline-flex min-h-11 items-center underline">Конфигурация ассистента</Link>
    <header>
      <h1 className="text-2xl font-semibold tracking-tight">Шлюз ассистента</h1>
      <p className="mt-1 max-w-2xl text-sm text-fg-muted">Статус и журнал выбранной компании. Этот экран только для чтения. Он не запускает сценарии, звонки и внешние отправки.</p>
    </header>
    {!result ? <p role="status" className="rounded-lg border border-line p-4">Состояние шлюза не подтверждено. Обновите страницу позже.</p> : <>
      <section aria-labelledby="gateway-state" className="rounded-lg border border-line p-4">
        <h2 id="gateway-state" className="mb-3 font-medium">Готовность</h2>
        <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div><dt className="text-sm text-fg-muted">AI-провайдер</dt><dd className="font-medium">AI не подключён</dd></div>
          <div><dt className="text-sm text-fg-muted">Изолированный тестовый адаптер</dt><dd>{result.syntheticEnabled ? "Разрешён только в изолированном режиме" : "Не разрешён для этой компании"}</dd></div>
          <div><dt className="text-sm text-fg-muted">Сохранённый режим ассистента</dt><dd>{result.assistantMode || "Не указан"}</dd></div>
          <div className="break-all"><dt className="text-sm text-fg-muted">Версия сохранённых настроек</dt><dd>{result.assistantConfigVersion || "Не сохранена"}</dd></div>
          <div className="break-all"><dt className="text-sm text-fg-muted">Опубликованная версия базы знаний</dt><dd>{result.knowledgeVersion || "Не опубликована"}</dd></div>
        </dl>
        <p className="mt-4 text-sm text-fg-muted">Режим и версии данных не означают, что AI подключён. Черновик базы знаний здесь не отображается.</p>
      </section>
      <section aria-labelledby="gateway-history" className="rounded-lg border border-line p-4">
        <h2 id="gateway-history" className="mb-2 font-medium">Последние операции шлюза</h2>
        <p className="mb-3 text-sm text-fg-muted">Технический журнал; в тестовом сценарии результаты синтетические. Данные клиентов, ответы диалогов и служебные токены здесь не показываются.</p>
        {result.history.length === 0 ? <p role="status">Операции шлюза пока не зарегистрированы.</p> :
          <ol className="space-y-2">
            {result.history.map((row) => <li key={row.id} className="grid min-w-0 gap-1 rounded-md border border-line p-3">
              <h3 className="break-all font-medium"><code>{row.operation}</code></h3>
              <p>{labels[row.status]}{row.code && <> · <code className="break-all">{row.code}</code></>}</p>
              <time className="text-sm text-fg-muted" dateTime={row.at}>{formatTime.format(new Date(row.at))} (Бишкек)</time>
              {row.timelineId && <p className="break-all text-xs text-fg-muted">Цепочка: <code>{row.timelineId}</code></p>}
            </li>)}
          </ol>}
      </section>
      <section aria-labelledby="gateway-events" className="rounded-lg border border-line p-4">
        <h2 id="gateway-events" className="mb-2 font-medium">Последние события шлюза</h2>
        <p className="mb-3 text-sm text-fg-muted">Состояние обработки очередью не подтверждает внешнюю доставку. Повтор и отложенная обработка отражаются в состоянии и числе попыток.</p>
        {!result.events ? <p role="status">Журнал событий не подтверждён.</p> :
          result.events.length === 0 ? <p role="status">События пока не зарегистрированы.</p> :
          <ol className="space-y-2">
            {result.events.map((event) => <li key={event.id} className="grid min-w-0 gap-1 rounded-md border border-line p-3">
              <h3 className="break-all font-medium"><code>{event.kind}</code></h3>
              <p className="break-words text-sm">Состояние очереди: <code>{event.state}</code> · попытки: {event.attempts}{event.code && <> · код: <code>{event.code}</code></>}</p>
              <p className="text-sm text-fg-muted">Возникло: <time dateTime={event.occurredAt}>{formatTime.format(new Date(event.occurredAt))}</time> (Бишкек)</p>
              {event.processedAt && <p className="text-sm text-fg-muted">Обработано: <time dateTime={event.processedAt}>{formatTime.format(new Date(event.processedAt))}</time> (Бишкек)</p>}
              <p className="break-all text-xs text-fg-muted">Цепочка: <code>{event.correlationId}</code> · схема {event.schemaVersion}</p>
            </li>)}
          </ol>}
      </section>
    </>}
  </section>;
}

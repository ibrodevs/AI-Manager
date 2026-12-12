import { djangoFetch } from "@/lib/django";
import { companyStates } from "@/components/platform5/control-types";

type Data = { companyCount?: number; accountCount?: number; activeAccountCount?: number; supportCount?: number; companies?: Record<string, number>; workers?: { name: string; checked_at: string; failed_count: number; processed_count: number }[] };
export default async function Page() {
  let data: Data | null = null;
  try {
    data = (await djangoFetch<{ result: Data }>("/platform-management/control/dashboard/", { companyId: null })).result;
  } catch {}
  return <section className="space-y-4">
    <h1 className="font-display text-3xl">Обзор платформы</h1>
    {!data && <p role="alert">Сводка сейчас недоступна.</p>}
    {data && <dl className="grid gap-4 sm:grid-cols-3">
      {Object.entries({ "Все компании": data.companyCount, "Все аккаунты": data.accountCount, "Активные аккаунты": data.activeAccountCount, "Обращения": data.supportCount,
        ...Object.fromEntries(Object.entries(data.companies ?? {}).map(([key, value]) => [companyStates[key] ?? key, value])) })
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => <div key={key} className="rounded-xl border border-line p-4"><dt>{key}</dt><dd className="mt-2 text-2xl">{value}</dd></div>)}
    </dl>}
    {data?.workers && <div className="space-y-2">
      <h2 className="text-lg font-semibold">Системные процессы</h2>
      {data.workers.length ? <ul className="space-y-1 text-sm">{data.workers.map(worker => <li key={worker.name}>
        {worker.name}: обработано {worker.processed_count}, ошибок {worker.failed_count} · {worker.checked_at}
      </li>)}</ul> : <p className="text-sm text-fg-muted">Нет сохранённых сигналов фоновых процессов.</p>}
    </div>}
    <p className="text-sm text-fg-muted">Показатели отражают сохранённые данные. Внешние статусы и метрики ресурсов не подставляются.</p>
  </section>;
}

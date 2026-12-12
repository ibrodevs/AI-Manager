import { COUNTERS, type Assignment, type Counter } from "./plan-types";

export function TenantPlan({data}:{data:Assignment}){
  return <section aria-label="Назначенный тариф компании" className="space-y-4 overflow-y-auto p-4 md:p-6">
    <h1 className="font-display text-2xl">Тариф и лимиты</h1>
    {!data.assigned||!data.plan ? <p>Тариф не назначен. Обратитесь к владельцу платформы.</p> : <>
      <p>{data.plan.label} · версия {data.plan.version} · {data.active?"Активен":"Доступ отключён или период закончился"}</p>
      {data.startsAt&&data.endsAt&&<p className="text-sm text-fg-muted">Период: {new Date(data.startsAt).toLocaleDateString("ru")} – {new Date(data.endsAt).toLocaleDateString("ru")}</p>}
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(COUNTERS).map(([k,label])=>{
        const value=data.usage[k as Counter]; if(!value)return null;
        return <li className="rounded-lg border border-line p-3" key={k}><p className="font-medium">{label}</p>
          <p>{new Intl.NumberFormat("ru",{maximumFractionDigits:2}).format(value.used)} / {value.limit??"без ограничения"}</p>
          {value.threshold!==null&&<p role="status" className="mt-1 text-xs text-warning">{value.threshold===100?"Лимит достигнут":"Использовано не менее 80% лимита"}</p>}
        </li>;
      })}</ul>
    </>}
    <p className="text-sm text-fg-muted">Доступ настраивается вручную. Списаний, банковских платежей и оплачиваемых счетов здесь нет.</p>
  </section>;
}

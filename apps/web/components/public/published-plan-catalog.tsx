import { publicPlans } from "@/lib/public-plans";

function formatPrice(amount: number, currency: string) {
  const formatted = new Intl.NumberFormat("ru-RU", { style: "currency", currency });
  const decimals = formatted.resolvedOptions().maximumFractionDigits ?? 2;
  return formatted.format(amount / 10 ** decimals);
}

/** Only the public Django projection is eligible for either public entry point. */
export async function PublishedPlanCatalog() {
  const { available, plans } = await publicPlans();
  return <div className="min-w-0">
    {!available ? <p role="status" className="mt-6 text-white/80">Каталог тарифов сейчас недоступен.</p>
      : plans.length === 0 ? <p role="status" className="mt-6 text-white/80">Публичные тарифы пока не опубликованы.</p>
        : <ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => <li key={plan.code} className="break-words rounded-xl border border-white/25 p-5">
            <h2 className="text-xl font-semibold">{plan.label}</h2>
            {plan.description && <p className="mt-2 whitespace-pre-wrap text-white/85">{plan.description}</p>}
            <p className="mt-4 font-medium">{plan.priceMinor !== null && plan.currency ? formatPrice(plan.priceMinor, plan.currency) : "Цена пока не опубликована."}</p>
          </li>)}
        </ul>}
  </div>;
}

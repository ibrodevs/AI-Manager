import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LandingShell, btnOutline, btnPrimary } from "@/components/landing/landing-chrome";
import { MinutesCalculator } from "@/components/public/minutes-calculator";
import { getPlans } from "@/lib/data/queries";
import { isDjango } from "@/lib/env";
import { PricesOnRequest } from "@/components/public/prices-on-request";
import { formatMoney } from "@/lib/format";

export const metadata = { title: "Тарифы" };

const FAQ = [
  ["Как оплатить?", "По счёту для юрлиц и ИП. Карта — при публичном запуске."],
  ["Что если минуты закончатся?", "Вы выбираете: оплачивать перерасход с потолком суммы или перевести AI в режим «Только заявки»."],
  ["Есть пробный период?", "Нет — позвоните на демо-линию и услышьте продукт сами."],
];
const h2 = "font-display text-[32px] font-semibold leading-[1.19] tracking-[-0.01em]";

export default async function Pricing() {
  const t = await getTranslations("pricing");
  const plans = isDjango ? [] : getPlans();
  const rows: [string, string[]][] = [
    ["Цена в месяц", plans.map((p) => formatMoney(p.priceMinor, p.currency))],
    ["Минуты", plans.map((p) => p.minutes.toLocaleString("ru-RU"))],
    ["Линии", plans.map((p) => String(p.lines))],
    ["AI-диалоги в чатах", plans.map((p) => (p.aiDialogs ? p.aiDialogs.toLocaleString("ru-RU") : "—"))],
    ["Режимы", plans.map((p) => String(p.modes.length))],
  ];
  // На телефоне все три тарифа помещаются без прокрутки; overflow-x — запас для увеличенного шрифта
  const first = "pl-3 pr-1 text-left sm:pl-6 sm:pr-4";
  return (
    <LandingShell>
      <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-14 sm:px-6 sm:pb-[120px] sm:pt-20">
        <h1 className="text-center font-display text-[40px] font-semibold leading-[1.07] tracking-[-0.015em] sm:text-[56px]">{t("title")}</h1>
        {plans.length === 0 ? <PricesOnRequest /> : <div className="mt-12 overflow-x-auto rounded-[12px] border border-line shadow-[var(--shadow-card)]" tabIndex={0} role="region" aria-label={t("title")}>
          <table className="w-full text-[13px] sm:text-[15px]">
            <thead>
              <tr><td className={first} />{plans.map((p) => <th key={p.key} scope="col" className="px-1.5 pb-4 pt-5 text-left font-display text-[16px] font-semibold sm:px-4 sm:pt-6 sm:text-[20px]">{p.name}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(([label, values], r) => (
                <tr key={label} className="border-t border-line">
                  <th scope="row" className={`${first} py-4 font-medium text-fg-faint`}>{label}</th>
                  {values.map((v, i) => <td key={plans[i]!.key} className={`whitespace-nowrap px-1.5 py-4 tabular-nums sm:px-4 ${r === 0 ? "font-semibold" : ""}`}>{v}</td>)}
                </tr>
              ))}
              <tr className="border-t border-line">
                <td className={first} />
                {plans.map((p, i) => <td key={p.key} className="px-1.5 py-5 sm:px-4"><Link href="/signup" aria-label={`${t("choose")}: ${p.name}`} className={`${i === 1 ? btnPrimary : btnOutline} max-sm:px-2 max-sm:text-[13px]`}>{t("choose")}</Link></td>)}
              </tr>
            </tbody>
          </table>
        </div>}
        <div className="mt-20 grid grid-cols-1 gap-x-12 gap-y-16 sm:mt-[100px] lg:grid-cols-2">
          {plans.length > 0 && <section>
            <h2 className={h2}>{t("calc")}</h2>
            <MinutesCalculator plans={plans.map((p) => ({ name: p.name, minutes: p.minutes }))} />
          </section>}
          <section>
            <h2 className={h2}>{t("faq")}</h2>
            <dl className="mt-6 flex flex-col">
              {FAQ.map(([q, a]) => <div key={q} className="border-t border-line py-5"><dt className="text-[16px] font-semibold">{q}</dt><dd className="mt-2 text-[16px] text-fg-faint">{a}</dd></div>)}
            </dl>
          </section>
        </div>
      </main>
    </LandingShell>
  );
}

import Link from "next/link";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import {
  Car, Check, ClipboardList, Clock, FileQuestion, Hospital, MessageCircleQuestion, MessagesSquare, Scissors, Send, Smile, Stethoscope, Tag, UserRoundCheck, Wrench,
} from "lucide-react";
import { DEMO_RECORDINGS } from "@/lib/demo-recordings";
import { LandingShell, btnOutline, btnPrimary } from "@/components/landing/landing-chrome";
import { ProductTabs } from "@/components/landing/product-tabs";
import { PromoBanner } from "@/components/landing/promo-banner";
import { BrowserCallButton, DemoRecording } from "@/components/public/demo-widgets";
import { getPlans } from "@/lib/data/queries";
import { isDjango } from "@/lib/env";
import { PricesOnRequest } from "@/components/public/prices-on-request";
import { formatMoney } from "@/lib/format";

export const metadata = { title: "ALL-менеджер — AI-администратор для звонков", description: "AI отвечает на звонки как живой человек: консультирует, записывает, передаёт сложное команде." };

const NICHE_ICONS = [Car, Scissors, Stethoscope, Smile, Wrench, Hospital];
const HANDLE_ICONS = [Tag, ClipboardList, UserRoundCheck, MessageCircleQuestion, MessagesSquare, Clock, FileQuestion];

const wrap = "mx-auto max-w-[1200px] px-4 sm:px-6";
const h2 = "font-display text-balance text-[32px] font-semibold leading-[1.15] tracking-[-0.015em] sm:text-[40px] sm:leading-[1.1]";

export default async function Landing() {
  const t = await getTranslations("landing");
  const bullets = t.raw("bullets") as string[];
  const how = t.raw("how") as [string, string][];
  const niches = t.raw("niches") as string[];
  const handles = t.raw("handles") as string[];
  const faq = t.raw("faq") as [string, string][];
  // Каталога с утверждёнными ценами на сервере ещё нет: демо-цены из макета реальным клиентам не показываем
  const plans = isDjango ? [] : getPlans();
  const promo = (await cookies()).get("landing_promo")?.value !== "off";
  const steps = [<StepForm key="form" />, <StepChat key="chat" />, <StepLead key="lead" />];
  const quote = DEMO_RECORDINGS[0]!;

  return (
    <LandingShell banner={promo && <PromoBanner text={t("banner")} link={t("bannerLink")} close={t("bannerClose")} />}>
      <main>
        <section className={`${wrap} pt-14 sm:pt-20`}>
          <div className="mx-auto flex max-w-[900px] flex-col items-center text-center">
            <h1 className="font-display text-balance text-[clamp(32px,10.2vw,40px)] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-[56px] lg:text-[64px] lg:leading-none">{t("heroTitle")}</h1>
            <p className="mt-6 max-w-[640px] text-pretty text-[18px] leading-[1.4] text-fg-faint">{t("heroSub")}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-2">
              <BrowserCallButton label={t("callBrowser")} className={btnPrimary} />
              <Link href="/signup" className={btnOutline}>{t("nav.cta")}</Link>
            </div>
            <p className="mt-4 text-[13px] text-fg-muted">{t("browserDemoNotice")}</p>
          </div>
          <div className="mt-12"><ProductTabs /></div>
          <ul className="mt-14 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {bullets.map((b) => <li key={b} className="flex gap-2.5 text-[15px] text-fg-secondary"><Check className="mt-0.5 size-4 shrink-0 text-[var(--cobalt)]" aria-hidden />{b}</li>)}
          </ul>
        </section>

        <section aria-labelledby="niches" className={`${wrap} py-16 sm:py-20`}>
          <h2 id="niches" className="text-center text-[15px] text-fg-faint">{t("nichesTitle")}</h2>
          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
            {niches.map((n, i) => { const Icon = NICHE_ICONS[i] ?? Wrench; return <li key={n} className="flex items-center gap-2 text-[17px] font-semibold text-fg-secondary"><Icon className="size-5" strokeWidth={1.5} aria-hidden />{n}</li>; })}
          </ul>
        </section>

        <section id="recordings" className="scroll-mt-[68px] bg-subtle py-20 sm:py-[100px]">
          <div className={wrap}>
            <div className="mx-auto max-w-[720px] text-center">
              <h2 className={h2}>{t("recordingsTitle")}</h2>
              <p className="mt-4 text-pretty text-[16px] text-fg-muted">{t("recordingsSub")}</p>
            </div>
            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {DEMO_RECORDINGS.map((recording) => <DemoRecording key={recording.id} tone="light" recording={recording} />)}
            </div>
            <div className="mt-8 flex justify-center"><BrowserCallButton label={t("tryAi")} className={btnOutline} /></div>
          </div>
        </section>

        <section id="how" className={`${wrap} scroll-mt-[68px] py-20 sm:py-[120px]`}>
          <h2 className={`${h2} text-center`}>{t("howTitle")}</h2>
          <ol className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {how.map(([title, text], i) => (
              <li key={title} className="flex flex-col overflow-hidden rounded-[12px] border border-line">
                <div aria-hidden className="flex h-[208px] items-center justify-center border-b border-line bg-subtle p-5">{steps[i]}</div>
                <div className="p-6">
                  <h3 className="font-display text-[20px] font-semibold leading-[1.3]"><span className="mr-2 tabular-nums text-fg-faint">{i + 1}</span>{title}</h3>
                  <p className="mt-2 text-[15px] text-fg-faint">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className={`${wrap} grid grid-cols-1 gap-10 pb-20 sm:pb-[120px] lg:grid-cols-2`}>
          <div className="flex flex-col justify-between gap-10">
            <h2 className={`${h2} max-w-[420px]`}>{t("handlesTitle")}</h2>
            <figure className="max-w-[460px]">
              <blockquote className="text-pretty text-[28px] font-normal leading-[1.23] tracking-[-0.015em] [font-family:var(--font-serif-quote),serif]">«{quote.lines[0]!.text}»</blockquote>
              <figcaption className="mt-5 text-[14px] text-fg-muted">{t("quoteSource", { name: quote.participants.ai.name, company: quote.company })}</figcaption>
            </figure>
          </div>
          <ul className="border-t border-line">
            {handles.map((h, i) => { const Icon = HANDLE_ICONS[i] ?? Check; return <li key={h} className="flex items-center gap-3 border-b border-line py-4 text-[16px]"><Icon className="size-[18px] shrink-0 text-fg-faint" strokeWidth={1.5} aria-hidden />{h}</li>; })}
          </ul>
        </section>

        <section id="pricing" className="scroll-mt-[68px] bg-subtle py-20 sm:py-[100px]">
          <div className={wrap}>
            <h2 className={`${h2} text-center`}>{t("pricingTitle")}</h2>
            {plans.length === 0 ? <PricesOnRequest /> : <><div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {plans.map((p, i) => (
                <div key={p.key} className="flex flex-col rounded-[12px] border border-line bg-bg p-6 shadow-[var(--shadow-card)]">
                  <h3 className="font-display text-[20px] font-semibold">{p.name}</h3>
                  <p className="mt-5 font-display text-[32px] font-semibold leading-none tracking-[-0.015em] lg:text-[40px]">{formatMoney(p.priceMinor, p.currency)}</p>
                  <p className="mt-2 text-[14px] text-fg-muted">{t("plan.perMonth")}</p>
                  <ul className="my-6 flex flex-col gap-3 border-t border-line pt-6 text-[15px] text-fg-secondary">
                    {[t("plan.minutes", { n: p.minutes }), t("plan.lines", { n: p.lines }), p.aiDialogs ? t("plan.dialogs", { n: p.aiDialogs }) : t("plan.voiceOnly")].map((x) => <li key={x}>{x}</li>)}
                  </ul>
                  <Link href="/signup" className={`${i === 1 ? btnPrimary : btnOutline} mt-auto`}>{t("nav.cta")}</Link>
                </div>
              ))}
            </div>
            <p className="mt-8 text-center text-[15px]"><Link href="/pricing" className="text-[var(--cobalt)] underline-offset-4 hover:underline">{t("plan.all")}</Link></p></>}
          </div>
        </section>

        <section id="faq" className={`${wrap} scroll-mt-[68px] py-20 sm:py-[120px]`}>
          <h2 className={`${h2} text-center`}>{t("faqTitle")}</h2>
          <dl className="mt-12 grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2">
            {faq.map(([q, a]) => <div key={q} className="border-t border-line pt-6"><dt className="font-display text-[20px] font-semibold leading-[1.3]">{q}</dt><dd className="mt-3 text-[16px] text-fg-faint">{a}</dd></div>)}
          </dl>
        </section>
      </main>
    </LandingShell>
  );
}

/* Иллюстрации к шагам: схемы экранов, данные совпадают с демо-сценарием автосервиса. */
const panel = "w-full max-w-[300px] rounded-[10px] border border-line bg-bg text-[13px] shadow-[var(--shadow-card)]";

function StepForm() {
  return (
    <div className={panel}>
      {[["Услуга", "Замена масла"], ["Цена", "1 500 сом"], ["Длительность", "30 минут"]].map(([k, v]) => (
        <div key={k} className="flex h-11 items-center justify-between border-b border-line px-3.5 last:border-0"><span className="text-fg-faint">{k}</span><span>{v}</span></div>
      ))}
    </div>
  );
}

function StepChat() {
  return (
    <div className="flex w-full max-w-[300px] flex-col gap-2 text-[13px]">
      <p className="ml-auto rounded-[10px] bg-[#e4edff] px-3 py-2">Сколько стоит замена масла?</p>
      <p className="mr-auto rounded-[10px] border border-line bg-bg px-3 py-2">1 500 сом, около получаса. Записать вас?</p>
      <div className={`${panel} mt-1 flex h-11 items-center justify-between pl-3.5 pr-2`}><span className="text-[#9fa1a7]">Ваш вопрос</span><span className="flex size-7 items-center justify-center rounded-[7px] bg-[var(--cobalt)] text-white"><Send className="size-3.5" /></span></div>
    </div>
  );
}

function StepLead() {
  return (
    <div className={`${panel} p-3.5`}>
      <div className="flex items-center justify-between"><span className="font-semibold">Замена масла</span><span className="rounded-[7px] bg-[#e4edff] px-2 py-0.5 text-[12px] text-[#1d5fd9]">Новая</span></div>
      <p className="mt-2 text-fg-faint">Азамат, Toyota Camry</p>
      <p className="text-fg-faint">Суббота, ближе к обеду</p>
      <div className="mt-3 flex gap-2 text-[12px]"><span className="rounded-[7px] bg-accent px-2.5 py-1.5 text-accent-fg">Взять</span><span className="rounded-[7px] border border-line px-2.5 py-1.5">Перезвонить</span></div>
    </div>
  );
}

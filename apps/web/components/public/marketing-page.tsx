import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav, SiteFooter } from "./site-chrome";
import { MarketingRequestForm } from "./marketing-request-form";
import { env } from "@/lib/env";
import { intakeStatus } from "@/lib/public-marketing";
import type { MarketingSource } from "@/lib/marketing-constants";

export function publicMetadata(title: string, description: string, path: string, index = true): Metadata {
  return {
    title, description, alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website" },
    robots: { index: index && env.DEMO_ENVIRONMENT !== "1", follow: env.DEMO_ENVIRONMENT !== "1" },
  };
}

export function MarketingPage({ title, intro, children }: { title: string; intro?: string; children?: React.ReactNode }) {
  return <div data-theme="dark" lang="ru" className="min-h-dvh bg-[#0a0a0a] text-[#f4f4f4]">
    <SiteNav />
    <main id="site-content" tabIndex={-1} className="mx-auto min-h-[62vh] max-w-6xl px-4 py-12 sm:py-20">
      <h1 className="max-w-3xl break-words font-display text-4xl font-semibold tracking-tight sm:text-6xl">{title}</h1>
      {intro && <p className="mt-5 max-w-3xl text-lg leading-relaxed text-white/80">{intro}</p>}
      {children}
    </main>
    <SiteFooter />
  </div>;
}

export function PublicLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex min-h-11 items-center rounded-full border border-white/35 px-5 text-white hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">{children}</Link>;
}

export async function IntakeSection({ source }: { source: MarketingSource }) {
  const state = await intakeStatus();
  return <section aria-labelledby="request-heading" className="mt-10 rounded-xl border border-white/20 p-5 sm:p-7">
    <h2 id="request-heading" className="mb-4 text-xl font-semibold">Запрос в отдел продаж</h2>
    {state.enabled
      ? <><p className="mb-4 max-w-xl text-sm text-white/80">Запрос сохраняется в кабинете отдела продаж. Не указывайте чувствительные данные и данные клиентов. <Link href="/legal/privacy" className="underline">Информация об обработке данных</Link>.</p>
         {state.noticeVersion.startsWith("isolated-synthetic-") && <p className="mb-4 rounded-md border border-amber-300/40 p-3 text-sm text-amber-200">Тестовый контур. Вводите только вымышленные данные и адрес @example.invalid.</p>}
         <MarketingRequestForm source={source} noticeVersion={state.noticeVersion} /></>
      : <p role="status" className="text-white/80">Форма пока недоступна. Запросы и сообщения не отправляются.</p>}
  </section>;
}

export function ContentCards({ entries }: { entries: readonly (readonly [string, string])[] }) {
  return <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {entries.map(([title, description]) => <li key={title} className="rounded-xl border border-white/20 p-5">
      <h2 className="mb-2 text-xl font-semibold">{title}</h2><p className="text-white/80">{description}</p>
    </li>)}
  </ul>;
}

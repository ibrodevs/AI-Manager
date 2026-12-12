import Link from "next/link";
import { SITE_PAGES } from "@/lib/marketing-constants";
import { TrackPublicAttribution } from "./marketing-request-form";

export const LEGAL_PAGES = [
  ["offer", "Публичная оферта"],
  ["privacy", "Политика обработки данных"],
  ["demoTerms", "Условия демо"],
  ["dpa", "Соглашение об обработке данных"],
] as const;

export function SiteNav() {
  return <header className="border-b border-white/15">
    <TrackPublicAttribution />
    <a className="sr-only focus:not-sr-only focus-visible:px-4 focus-visible:py-2" href="#site-content">К основному содержанию</a>
    <nav aria-label="Основная навигация" className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
      <Link href="/" className="mr-auto inline-flex min-h-11 items-center gap-2 font-medium">
        <span aria-hidden="true" className="grid size-6 place-items-center rounded bg-white text-xs text-black">A</span>ALL-менеджер
      </Link>
      <Link className="nav-public hidden sm:inline-flex" href="/features">Возможности</Link>
      <Link className="nav-public hidden md:inline-flex" href="/pricing">Тарифы</Link>
      <Link className="nav-public" href="/login">Войти</Link>
      <Link className="nav-public border border-white/30" href="/register">Регистрация</Link>
      <details className="relative">
        <summary className="nav-public cursor-pointer">Разделы</summary>
        <ul className="absolute right-0 z-20 mt-2 min-w-48 rounded-lg border border-white/35 bg-[#161616] p-2 shadow-xl">
          {SITE_PAGES.map(([href, label]) => <li key={href}><Link href={href} className="nav-public flex">{label}</Link></li>)}
        </ul>
      </details>
    </nav>
  </header>;
}

export function SiteFooter() {
  return <footer className="border-t border-white/15">
    <nav aria-label="Навигация в подвале" className="mx-auto flex max-w-6xl flex-wrap gap-x-4 gap-y-2 px-4 py-7 text-sm text-white/80">
      {SITE_PAGES.map(([href, label]) => <Link href={href} key={href} className="inline-flex min-h-9 items-center hover:underline">{label}</Link>)}
      {LEGAL_PAGES.map(([slug, label]) => <Link href={`/legal/${slug}`} key={slug} className="inline-flex min-h-9 items-center hover:underline">{label}</Link>)}
      <Link href="/reset" className="inline-flex min-h-9 items-center hover:underline">Восстановить пароль</Link>
    </nav>
  </footer>;
}

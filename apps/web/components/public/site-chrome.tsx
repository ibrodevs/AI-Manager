import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "./locale-switcher";
import { SITE_PAGES } from "@/lib/marketing-constants";
import { TrackPublicAttribution } from "./marketing-request-form";

export const LEGAL_PAGES = [
  ["offer", "Публичная оферта"],
  ["privacy", "Политика обработки данных"],
  ["demoTerms", "Условия демо"],
  ["dpa", "Соглашение об обработке данных"],
] as const;

export async function SiteNav() {
  const t = await getTranslations("publicNav");
  return <header className="border-b border-white/15">
    <TrackPublicAttribution />
    <a className="sr-only focus:not-sr-only focus-visible:px-4 focus-visible:py-2" href="#site-content">{t("skip")}</a>
    <nav aria-label={t("main")} className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
      <Link href="/" className="mr-auto inline-flex min-h-11 items-center gap-2 font-medium">
        <span aria-hidden="true" className="grid size-6 place-items-center rounded bg-white text-xs text-black">A</span>ALL-менеджер
      </Link>
      <Link className="nav-public hidden sm:inline-flex" href="/features">{t("features")}</Link>
      <Link className="nav-public hidden md:inline-flex" href="/pricing">{t("pricing")}</Link>
      <Link className="nav-public" href="/login">{t("login")}</Link>
      <Link className="nav-public border border-white/30" href="/register">{t("register")}</Link>
      <LocaleSwitcher />
      <details className="relative ml-auto sm:ml-0">
        <summary className="nav-public cursor-pointer">{t("more")}</summary>
        <ul className="absolute right-0 z-20 mt-2 min-w-48 rounded-lg border border-white/35 bg-[#161616] p-2 shadow-xl">
          {SITE_PAGES.map(([href]) => <li key={href}><Link href={href} className="nav-public flex">{t(href.slice(1))}</Link></li>)}
        </ul>
      </details>
    </nav>
  </header>;
}

export async function SiteFooter() {
  const t = await getTranslations("publicNav");
  return <footer className="border-t border-white/15">
    <nav aria-label={t("footer")} className="mx-auto flex max-w-6xl flex-wrap gap-x-4 gap-y-2 px-4 py-7 text-sm text-white/80">
      {SITE_PAGES.map(([href]) => <Link href={href} key={href} className="inline-flex min-h-9 items-center hover:underline">{t(href.slice(1))}</Link>)}
      {LEGAL_PAGES.map(([slug]) => <Link href={`/legal/${slug}`} key={slug} className="inline-flex min-h-9 items-center hover:underline">{t(slug)}</Link>)}
      <Link href="/reset" className="inline-flex min-h-9 items-center hover:underline">{t("reset")}</Link>
    </nav>
  </footer>;
}

import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BRAND } from "@/lib/brand";
import { display, serif } from "./fonts";
import { MobileMenu } from "./mobile-menu";

export const btn = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-3 text-[15px] transition-colors [&_svg]:size-4 [&_svg]:shrink-0";
export const btnPrimary = `${btn} bg-accent text-accent-fg hover:bg-accent-hover`;
export const btnOutline = `${btn} border border-line bg-bg text-fg hover:bg-hover`;

export function Logo({ inverted }: { inverted?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2 whitespace-nowrap text-[16px] font-semibold ${inverted ? "text-white" : "text-fg"}`}>
      <span aria-hidden className={`flex size-6 items-center justify-center rounded-[7px] text-[12px] ${inverted ? "bg-white text-[#1c1d1f]" : "bg-accent text-accent-fg"}`}>A</span>{BRAND}
    </Link>
  );
}

/** Светлая оболочка публичных страниц: токены .landing, шрифты, шапка и футер. */
export function LandingShell({ banner, children }: { banner?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`landing flex min-h-dvh flex-col ${display.variable} ${serif.variable}`}>
      {banner}
      <LandingNav />
      <div className="flex-1">{children}</div>
      <LandingFooter />
    </div>
  );
}

async function LandingNav() {
  const t = await getTranslations("landing.nav");
  const tl = await getTranslations("landing");
  const links = [{ href: "/#how", label: t("how") }, { href: "/pricing", label: t("pricing") }, { href: "/#faq", label: t("faq") }];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-2 px-4 sm:px-6">
        <div className="flex flex-1"><Logo /></div>
        <nav aria-label={tl("menu")} className="hidden items-center gap-7 md:flex">
          {links.map((l) => <Link key={l.href} href={l.href} className="text-[15px] text-fg-secondary hover:text-fg-faint">{l.label}</Link>)}
        </nav>
        <div className="flex flex-1 items-center justify-end gap-2">
          <Link href="/login" className={`${btn} text-fg hover:bg-hover max-md:hidden`}>{t("login")}</Link>
          <Link href="/signup" className={`${btnPrimary} max-[359px]:hidden`}>{t("cta")}</Link>
          <MobileMenu label={tl("menu")} links={[...links, { href: "/login", label: t("login") }]} />
        </div>
      </div>
    </header>
  );
}

async function LandingFooter() {
  const t = await getTranslations("landing");
  const cols = [
    { title: t("footerCols.product"), links: [["/#recordings", t("footerCols.recordings")], ["/#how", t("nav.how")], ["/pricing", t("nav.pricing")], ["/#faq", t("nav.faq")]] },
    { title: t("footerCols.cabinet"), links: [["/login", t("nav.login")], ["/signup", t("footerCols.signup")]] },
    { title: t("footerCols.docs"), links: (["offer", "privacy", "demoTerms", "dpa"] as const).map((k) => [`/legal/${k}`, t(`legal.${k}`)]) },
  ];
  return (
    <footer className="bg-black text-white">
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 lg:py-[100px]">
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1"><Logo inverted /></div>
          {cols.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="text-[15px] text-[#b5bdc9]">{c.title}</p>
              <ul className="mt-4 flex flex-col gap-3 text-[14px]">
                {c.links.map(([href, label]) => <li key={href}><Link href={href!} className="hover:text-[#b5bdc9]">{label}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-20 text-[14px] text-[#b5bdc9]">{t("footer")}</p>
      </div>
    </footer>
  );
}

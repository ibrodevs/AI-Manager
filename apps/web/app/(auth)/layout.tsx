import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "@/components/public/locale-switcher";

/** Две колонки на больших экранах; на мобильном только форма. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("authCore");
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-app md:grid-cols-[1fr_1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 text-[13px] font-medium">
            <span className="flex size-6 items-center justify-center rounded-[6px] bg-accent font-display text-[11px] font-semibold text-accent-fg">A</span>
            ALL-менеджер
          </Link>
          <LocaleSwitcher />
        </div>
        <main className="flex min-w-0 flex-1 items-center justify-center py-10">
          <div className="w-full min-w-0 max-w-[360px] [overflow-wrap:anywhere]">{children}</div>
        </main>
      </div>
      <aside className="hero-horizon relative hidden flex-col justify-end overflow-hidden p-10 md:flex">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_30%,rgba(255,255,255,0.12),transparent)]" />
        <div className="relative max-w-md rounded-[24px] bg-black/25 p-7 backdrop-blur-sm">
          <p className="mt-3 text-[15px] leading-6 text-white/85">{t("pitch")}</p>
        </div>
      </aside>
    </div>
  );
}

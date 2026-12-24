import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/landing/landing-chrome";
import { display } from "@/components/landing/fonts";
import { isSupabase, isDjango } from "@/lib/env";
import assistantShot from "@/public/landing/assistant-desktop.webp";

/** Две колонки: слева форма 360px, справа панель с продуктом. На телефоне — только форма. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("auth");
  const tl = await getTranslations("landing.product");
  return (
    <div className={`landing grid min-h-dvh grid-cols-1 md:grid-cols-2 ${display.variable}`}>
      <div className="flex min-w-0 flex-col px-4 py-6 sm:px-10">
        <div className="flex"><Logo /></div>
        <main className="flex flex-1 items-center justify-center py-10">
          {/* Поля 16px: iOS не увеличивает страницу при фокусе */}
          <div className="w-full max-w-[360px] [&_button.h-10]:text-[15px] [&_button]:rounded-[10px] [&_input.h-10]:px-2.5 [&_input:not([inputmode])]:text-[16px]">{children}</div>
        </main>
      </div>
      <aside className="relative hidden flex-col overflow-hidden border-l border-line bg-subtle pl-10 pt-20 md:flex lg:pl-16 lg:pt-[100px]">
        <p className="max-w-[520px] text-pretty pr-10 font-display text-[24px] font-semibold leading-[1.25] tracking-[-0.01em] lg:text-[32px] lg:leading-[1.19]">{t("pitch")}</p>
        {/* Демо-телефон показываем только когда есть телефония; в Hackathon MVP — браузерный тест в кабинете */}
        {!isSupabase && !isDjango && (
          <p className="mt-6 text-[15px] text-fg-muted">{t("demoNumber")}: <a href="tel:+996312900900" className="whitespace-nowrap text-[var(--cobalt)] underline-offset-4 hover:underline">+996 312 900 900</a></p>
        )}
        <div className="relative mt-14 min-h-[320px] flex-1 overflow-hidden rounded-tl-[14px] shadow-[0_0_0_1px_#e4e7ec,var(--shadow-raised)]">
          <Image loading="eager" src={assistantShot} alt={tl("alt", { tab: tl("assistant") })} fill sizes="(min-width: 768px) 1100px, 1px" className="object-cover object-left-top" />
        </div>
      </aside>
    </div>
  );
}

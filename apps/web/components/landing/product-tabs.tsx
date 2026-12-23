"use client";
import { getImageProps, type StaticImageData } from "next/image";
import { Tabs } from "radix-ui";
import { useTranslations } from "next-intl";
import callsDesktop from "@/public/landing/calls-desktop.webp";
import callsMobile from "@/public/landing/calls-mobile.webp";
import leadsDesktop from "@/public/landing/leads-desktop.webp";
import leadsMobile from "@/public/landing/leads-mobile.webp";
import assistantDesktop from "@/public/landing/assistant-desktop.webp";
import assistantMobile from "@/public/landing/assistant-mobile.webp";
import knowledgeDesktop from "@/public/landing/knowledge-desktop.webp";
import knowledgeMobile from "@/public/landing/knowledge-mobile.webp";

const TABS = [
  { key: "calls", desktop: callsDesktop, mobile: callsMobile },
  { key: "leads", desktop: leadsDesktop, mobile: leadsMobile },
  { key: "assistant", desktop: assistantDesktop, mobile: assistantMobile },
  { key: "knowledge", desktop: knowledgeDesktop, mobile: knowledgeMobile },
] as const;

/** Настоящие снимки кабинета: на телефоне — снимок мобильной версии, а не уменьшенный десктоп. */
function Shot({ desktop, mobile, alt, eager }: { desktop: StaticImageData; mobile: StaticImageData; alt: string; eager: boolean }) {
  const common = { alt, loading: eager ? "eager" as const : "lazy" as const };
  const wide = getImageProps({ ...common, src: desktop, sizes: "(min-width: 1248px) 1200px, 100vw" }).props;
  const { alt: imgAlt, ...narrow } = getImageProps({ ...common, src: mobile, sizes: "100vw" }).props;
  return (
    <picture>
      <source media="(min-width: 640px)" srcSet={wide.srcSet} sizes={wide.sizes} width={desktop.width} height={desktop.height} />
      <img {...narrow} alt={imgAlt} fetchPriority={eager ? "high" : undefined} className="block h-auto w-full" />
    </picture>
  );
}

export function ProductTabs() {
  const t = useTranslations("landing.product");
  return (
    <Tabs.Root defaultValue="calls">
      <Tabs.List aria-label={t("label")} className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto sm:gap-4">
        {TABS.map(({ key }) => (
          <Tabs.Trigger key={key} value={key} className="h-11 shrink-0 border-b-2 border-transparent px-2.5 text-[15px] text-fg-faint transition-colors hover:text-fg focus-visible:-outline-offset-2 data-[state=active]:border-fg data-[state=active]:text-fg sm:px-3">{t(key)}</Tabs.Trigger>
        ))}
      </Tabs.List>
      {TABS.map(({ key, desktop, mobile }, i) => (
        <Tabs.Content key={key} value={key} className="mt-6 overflow-hidden rounded-[14px] shadow-[0_0_0_1px_#e4e7ec,var(--shadow-raised),rgba(28,40,64,0.04)_0_12px_30px]">
          <Shot desktop={desktop} mobile={mobile} alt={t("alt", { tab: t(key) })} eager={i === 0} />
        </Tabs.Content>
      ))}
      <p className="mt-4 text-center text-[13px] text-fg-muted">{t("note")}</p>
    </Tabs.Root>
  );
}

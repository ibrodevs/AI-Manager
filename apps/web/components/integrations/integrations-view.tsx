"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Send, Globe, MessageCircle, Camera, Building2, CalendarDays, Sheet as SheetIcon, Webhook, Code2, Bot } from "lucide-react";
import { Button, PageHeader, Pill, Sheet, type Tone } from "@all/ui";
import type { Integration } from "@all/types";

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  telegram_notify: Send, telegram_channel: Bot, widget: Globe, whatsapp: MessageCircle, instagram: Camera, bitrix24: Building2, amocrm: Building2,
  google_calendar: CalendarDays, yclients: CalendarDays, google_sheets: SheetIcon, webhooks: Webhook, api: Code2,
};
const TONE: Record<Integration["status"], Tone> = {
  connected: "success", error: "danger", reconnect: "warning", disabled: "neutral",
  not_connected: "neutral", not_implemented: "neutral", plan_locked: "neutral",
};

export function IntegrationsView({ items, openKey, canManage, voice }: { items: Integration[]; openKey?: string; canManage: boolean; voice?: React.ReactNode }) {
  const t = useTranslations("integrations");
  const [open, setOpen] = React.useState<string | undefined>(openKey);
  const groups = (["channels", "crm", "calendars", "sheets", "developers"] as const).map((g) => ({ g, list: items.filter((i) => i.group === g) }));
  const current = items.find((i) => i.key === open);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        {voice}
        <p className="py-4 text-[13px] text-pretty text-fg-muted">{t("intro")}</p>
        {items.length === 0 ? <p className="rounded-[var(--radius-panel)] border border-line p-4 text-[13px] text-fg-muted">{t("empty")}</p> : groups.filter(({ list }) => list.length).map(({ g, list }) => (
          <section key={g} className="mb-6" aria-label={t(`groups.${g}`)}>
            <h2 className="mb-2.5 font-display text-[17px] font-bold leading-6 tracking-[-0.03em]">{t(`groups.${g}`)}</h2>
            <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line">
              {list.map((i) => {
                const Icon = ICON[i.key] ?? Globe;
                return <div key={i.key} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:flex-nowrap">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-card)] bg-active"><Icon className="size-4 text-fg-secondary" /></span>
                  <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-48px)]">
                    <div className="text-sm font-semibold">{t(`names.${i.key}` as "names.api")}</div>
                    <p className="text-[13px] text-fg-muted">{t(`desc.${i.key}` as "desc.api")}</p>
                  </div>
                  <Pill tone={TONE[i.status]} className="max-sm:ml-12">{t(`statuses.${i.status}`)}</Pill>
                  <Button size="sm" className="max-sm:ml-auto" onClick={() => setOpen(i.key)}>{t("details")}</Button>
                </div>;
              })}
            </div>
          </section>
        ))}
      </div>
      {current && <IntegrationSheet i={current} canManage={canManage} onClose={() => setOpen(undefined)} />}
    </div>
  );
}

function IntegrationSheet({ i, canManage, onClose }: { i: Integration; canManage: boolean; onClose: () => void }) {
  const t = useTranslations("integrations");
  const prerequisites = t.raw(`requirements.${i.key}`) as string[];
  return <Sheet open onOpenChange={(v) => !v && onClose()} title={t(`names.${i.key}` as "names.api")} description={t(`statuses.${i.status}`)} width={560}>
    <div className="space-y-4 text-[13px]">
      <p className="text-fg-muted">{i.status === "not_implemented" ? t("notImplementedInfo") : i.status === "plan_locked" ? t("planInfo") : i.status === "connected" ? t("connectedInfo") : t("availableInfo")}</p>
      <div>
        <h3 className="mb-2 font-display text-[15px] font-bold leading-5 tracking-[-0.02em]">{t("requiredToLaunch")}</h3>
        <ol className="list-decimal space-y-2 pl-5 text-fg-secondary">
          {prerequisites.map((item) => <li key={item}>{item}</li>)}
        </ol>
      </div>
      {!canManage && <p className="rounded-[var(--radius-card)] bg-subtle px-3.5 py-3 text-fg-secondary">{t("readOnly")}</p>}
    </div>
  </Sheet>;
}

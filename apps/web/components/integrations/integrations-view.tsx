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
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5 sm:px-5">
        {voice}
        <p className="py-4 text-sm text-fg-muted">{t("intro")}</p>
        {items.length === 0 ? <p className="rounded-lg border border-line p-4 text-sm text-fg-muted">{t("empty")}</p> : groups.filter(({ list }) => list.length).map(({ g, list }) => (
          <section key={g} className="mb-5" aria-label={t(`groups.${g}`)}>
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-muted">{t(`groups.${g}`)}</h2>
            <div className="overflow-hidden rounded-xl border border-line">
              {list.map((i) => {
                const Icon = ICON[i.key] ?? Globe;
                return <div key={i.key} className="flex flex-wrap items-center gap-3 border-b border-line p-3 last:border-b-0 sm:flex-nowrap">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle"><Icon className="size-4 text-fg-secondary" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{t(`names.${i.key}` as "names.api")}</div>
                    <p className="text-xs text-fg-muted">{t(`desc.${i.key}` as "desc.api")}</p>
                  </div>
                  <Pill tone={TONE[i.status]}>{t(`statuses.${i.status}`)}</Pill>
                  <Button size="sm" variant="ghost" onClick={() => setOpen(i.key)}>{t("details")}</Button>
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
    <div className="space-y-4 text-sm">
      <p className="text-fg-muted">{i.status === "not_implemented" ? t("notImplementedInfo") : i.status === "plan_locked" ? t("planInfo") : i.status === "connected" ? t("connectedInfo") : t("availableInfo")}</p>
      <div>
        <h3 className="mb-2 font-medium">{t("requiredToLaunch")}</h3>
        <ol className="list-decimal space-y-2 pl-5 text-fg-secondary">
          {prerequisites.map((item) => <li key={item}>{item}</li>)}
        </ol>
      </div>
      {!canManage && <p className="rounded-lg border border-line p-3 text-fg-muted">{t("readOnly")}</p>}
    </div>
  </Sheet>;
}

"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { AudioLines, Bot, Database, Ear, Phone, RefreshCw, Server, Volume2 } from "lucide-react";
import { Button, Pill, type Tone } from "@all/ui";
import type { VoiceComponent, VoiceStatus } from "@all/types";
import { fetchVoiceStatus } from "@/lib/read";
import { useFormat } from "@/lib/use-format";

const ICON: Record<VoiceComponent["key"], React.ComponentType<{ className?: string }>> = {
  worker: Server, livekit: AudioLines, sip: Phone, stt: Ear, tts: Volume2, llm: Bot, storage: Database,
};
const TONE: Record<VoiceComponent["state"], Tone> = { ok: "success", test_mode: "warning", not_configured: "neutral", unavailable: "danger" };

/** Что готово к звонкам, а что нет и почему. Реквизиты и адреса сервер сюда не передаёт. */
export function VoiceStatusPanel({ initial }: { initial: VoiceStatus }) {
  const t = useTranslations("voiceStatus");
  const { formatDateTime } = useFormat();
  const [data, setData] = React.useState(initial);
  const [failed, setFailed] = React.useState(false);
  const [pending, start] = React.useTransition();
  const refresh = () => start(async () => {
    try {
      const next = await fetchVoiceStatus();
      if (next) setData(next);
      setFailed(!next);
    } catch { setFailed(true); }
  });
  const { line } = data;
  const tone: Tone = !line.ready ? "danger" : line.testMode ? "warning" : "success";
  return (
    <section aria-label={t("title")} className="mt-4" data-testid="voice-status">
      <div className="mb-2.5 flex flex-wrap items-center gap-2.5">
        <h2 className="font-display text-[17px] font-bold leading-6 tracking-[-0.03em]">{t("title")}</h2>
        <Pill tone={tone}>{t(!line.ready ? "line.off" : line.testMode ? "line.test" : "line.on")}</Pill>
        <span className="ml-auto text-xs tabular-nums text-fg-muted">{t("checked", { at: formatDateTime(data.checkedAt) })}</span>
        <Button size="sm" variant="ghost" icon={<RefreshCw />} loading={pending} onClick={refresh}>{t("refresh")}</Button>
      </div>
      {failed && <p role="alert" className="mb-2 text-xs text-danger">{t("refreshFailed")}</p>}
      {line.reasons.length > 0 && (
        <div className="mb-2.5 rounded-[var(--radius-panel)] bg-warning-bg px-4 py-3 text-[13px] text-warning">
          <p className="font-semibold">{t("why")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {[...new Set(line.reasons.map((r) => r.detail))].map((detail) => <li key={detail}>{detail}</li>)}
          </ul>
        </div>
      )}
      <ul className="overflow-hidden rounded-[var(--radius-panel)] border border-line">
        {data.components.map((c) => {
          const Icon = ICON[c.key];
          return (
            <li key={c.key} data-component={c.key} data-state={c.state} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:flex-nowrap">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-card)] bg-active"><Icon className="size-4 text-fg-secondary" /></span>
              <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-48px)]">
                <div className="text-sm font-semibold">{t(`components.${c.key}`)}</div>
                <p className="text-[13px] text-pretty text-fg-muted">{c.detail || t(`about.${c.key}`)}</p>
              </div>
              <Pill tone={TONE[c.state]} className="max-sm:ml-12">{t(`states.${c.state}`)}</Pill>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

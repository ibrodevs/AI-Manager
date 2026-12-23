"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { AudioLines, Bot, Database, Ear, Phone, RefreshCw, Server, Volume2 } from "lucide-react";
import { Button, Pill, type Tone } from "@all/ui";
import type { VoiceComponent, VoiceStatus } from "@all/types";
import { fetchVoiceStatus } from "@/lib/read";
import { formatDateTime } from "@/lib/format";

const ICON: Record<VoiceComponent["key"], React.ComponentType<{ className?: string }>> = {
  worker: Server, livekit: AudioLines, sip: Phone, stt: Ear, tts: Volume2, llm: Bot, storage: Database,
};
const TONE: Record<VoiceComponent["state"], Tone> = { ok: "success", test_mode: "warning", not_configured: "neutral", unavailable: "danger" };

/** Что готово к звонкам, а что нет и почему. Реквизиты и адреса сервер сюда не передаёт. */
export function VoiceStatusPanel({ initial }: { initial: VoiceStatus }) {
  const t = useTranslations("voiceStatus");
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
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-xs font-medium uppercase tracking-wide text-fg-muted">{t("title")}</h2>
        <Pill tone={tone}>{t(!line.ready ? "line.off" : line.testMode ? "line.test" : "line.on")}</Pill>
        <span className="ml-auto text-xs text-fg-faint tabular-nums">{t("checked", { at: formatDateTime(data.checkedAt) })}</span>
        <Button size="sm" variant="ghost" icon={<RefreshCw />} loading={pending} onClick={refresh}>{t("refresh")}</Button>
      </div>
      {failed && <p role="alert" className="mb-2 text-xs text-danger">{t("refreshFailed")}</p>}
      {line.reasons.length > 0 && (
        <div className="mb-2 rounded-xl border border-line p-3 text-sm">
          <p className="font-medium">{t("why")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-fg-secondary">
            {[...new Set(line.reasons.map((r) => r.detail))].map((detail) => <li key={detail}>{detail}</li>)}
          </ul>
        </div>
      )}
      <ul className="overflow-hidden rounded-xl border border-line">
        {data.components.map((c) => {
          const Icon = ICON[c.key];
          return (
            <li key={c.key} data-component={c.key} data-state={c.state} className="flex items-center gap-3 border-b border-line p-3 last:border-b-0">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle"><Icon className="size-4 text-fg-secondary" /></span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{t(`components.${c.key}`)}</div>
                <p className="text-xs text-fg-muted">{c.detail || t(`about.${c.key}`)}</p>
              </div>
              <Pill tone={TONE[c.state]}>{t(`states.${c.state}`)}</Pill>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

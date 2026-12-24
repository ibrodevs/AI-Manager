"use client";
import Link from "next/link";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, PowerOff } from "lucide-react";
import type { AiMode } from "@all/types";
import { cn, toast } from "@all/ui";
import { requestAiMode } from "@/lib/ai-mode-client";

export interface BannerData {
  limitPct: number;
  integrationError?: string;
  unpaid?: boolean;
  support?: boolean;
  kbLow?: boolean;
}

function Bar({ tone, children }: { tone: "danger" | "warning"; children: React.ReactNode }) {
  return (
    <div role="status" className={cn("flex min-h-9 shrink-0 items-center gap-2 px-4 py-2 text-[13px]",
      tone === "danger" ? "bg-danger-bg text-danger" : "bg-warning-bg text-warning")}>
      {children}
    </div>
  );
}

/** Баннеры под верхней полосой: AI выключен, лимит 80/100%, ошибка интеграции, неоплата */
export function Banners({ data, aiMode, canToggleAi }: { data: BannerData; aiMode: AiMode; canToggleAi: boolean }) {
  const t = useTranslations("banners");
  const ta = useTranslations("ai");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  async function enable() {
    if (busy.current || !canToggleAi || aiMode !== "off") return;
    busy.current = true; setPending(true); setError(undefined);
    try {
      const result = await requestAiMode("on");
      if (!result) return;
      if (!result.ok) { setError(result.error); toast.error(result.error); return; }
      if (result.data !== "on") { setError(ta("requestFailed")); toast.error(ta("requestFailed")); return; }
      toast(ta("applied")); router.refresh();
    } catch { setError(ta("requestFailed")); toast.error(ta("requestFailed")); }
    finally { busy.current = false; setPending(false); }
  }
  return (
    <>
      {aiMode === "off" && (
        <Bar tone="danger">
          <PowerOff className="size-4 shrink-0" aria-hidden /> {ta("bannerOff")}
          {canToggleAi && <button type="button" className="ml-auto h-[26px] shrink-0 rounded-full bg-danger-solid px-3 font-semibold text-danger-solid-fg hover:brightness-90 disabled:opacity-60" disabled={pending} aria-busy={pending} onClick={enable}>{pending ? ta("loading") : ta("turnOn")}</button>}
        </Bar>
      )}
      {aiMode === "off" && error && <div role="alert" className="bg-danger-bg px-4 pb-2 text-[13px] text-danger">{error}</div>}
      {data.limitPct >= 100 ? (
        <Bar tone="danger"><AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("limit100")}<Link href="/app/billing" className="ml-auto shrink-0 font-bold underline underline-offset-[3px]">{t("buy")}</Link></Bar>
      ) : data.limitPct >= 80 ? (
        <Bar tone="warning"><AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("limit80", { pct: Math.round(data.limitPct) })}<Link href="/app/billing" className="ml-auto shrink-0 font-bold underline underline-offset-[3px]">{t("buy")}</Link></Bar>
      ) : null}
      {data.kbLow && <Bar tone="warning"><AlertTriangle className="size-4 shrink-0" aria-hidden /> {t(aiMode === "off" ? "kbLowOff" : "kbLow")}<Link href="/app/knowledge" className="ml-auto shrink-0 font-bold underline underline-offset-[3px]">{t("fix")}</Link></Bar>}
      {data.integrationError && <Bar tone="warning"><AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("integrationError", { name: data.integrationError })}<Link href="/app/integrations" className="ml-auto shrink-0 font-bold underline underline-offset-[3px]">{t("fix")}</Link></Bar>}
      {data.unpaid && <Bar tone="danger"><AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("unpaid")}<Link href="/app/billing" className="ml-auto shrink-0 font-bold underline underline-offset-[3px]">{t("pay")}</Link></Bar>}
    </>
  );
}

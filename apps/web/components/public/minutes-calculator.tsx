"use client";
import * as React from "react";
import { useTranslations } from "next-intl";

export function MinutesCalculator({ plans }: { plans: { name: string; minutes: number }[] }) {
  const t = useTranslations("pricing");
  const [calls, setCalls] = React.useState(40);
  const [avg, setAvg] = React.useState(2.5);
  const need = Math.round(calls * avg * 30 * 0.6); // AI берёт ~60% звонков при переадресации «если не ответили»
  const fit = plans.find((p) => p.minutes >= need) ?? plans.at(-1)!;
  const row = "flex flex-col gap-2 text-[15px]";
  return (
    <div className="mt-6 flex flex-col gap-6 rounded-[12px] border border-line bg-bg p-6 shadow-[var(--shadow-card)]">
      <label className={row}><span className="flex justify-between text-fg-faint">{t("callsPerDay")}<span className="tabular-nums text-fg">{calls}</span></span><input type="range" min={5} max={300} value={calls} onChange={(e) => setCalls(Number(e.target.value))} className="accent-[var(--cobalt)]" /></label>
      <label className={row}><span className="flex justify-between text-fg-faint">{t("avgMinutes")}<span className="tabular-nums text-fg">{avg}</span></span><input type="range" min={1} max={8} step={0.5} value={avg} onChange={(e) => setAvg(Number(e.target.value))} className="accent-[var(--cobalt)]" /></label>
      <p className="font-display text-[24px] font-semibold tracking-[-0.01em]">{t("neededApprox", { count: need.toLocaleString("ru-RU") })}</p>
      <p className="text-[15px] text-fg-faint">{t("recommended", { name: fit.name })}</p>
    </div>
  );
}

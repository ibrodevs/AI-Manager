"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Expand, Lock, Table2, BarChart3 } from "lucide-react";
import { PageHeader, Panel, Select, Sheet, cn } from "@all/ui";
import type { getAnalytics } from "@/lib/data/queries";
import { WEEKDAYS } from "@/lib/format";

type Data = ReturnType<typeof getAnalytics>;

export function AnalyticsView({ data, days, branches }: { data: Data; days: number; branches: { id: string; name: string }[] }) {
  const t = useTranslations("analytics");
  const te = useTranslations("enums");
  const tn = useTranslations("nav");
  const router = useRouter();
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [asTable, setAsTable] = React.useState<Record<string, boolean>>({});

  const charts: { key: string; title: string; render: (big: boolean) => React.ReactNode; table: () => React.ReactNode }[] = [
    {
      key: "funnel", title: t("funnel"),
      render: () => <Funnel steps={data.funnel.map((f) => ({ label: t(`funnelSteps.${f.key}`), value: f.value, href: f.key === "leads" || f.key === "won" ? `/app/leads${f.key === "won" ? "?view=all" : ""}` : `/app/calls${f.key === "target" ? "" : ""}` }))} />,
      table: () => <SimpleTable head={[t("step"), t("value")]} rows={data.funnel.map((f) => [t(`funnelSteps.${f.key}`), f.value])} />,
    },
    {
      key: "load", title: t("load"),
      render: (big) => <Heatmap heat={data.heat} big={big} />,
      table: () => <SimpleTable head={[t("day"), ...Array.from({ length: 24 }, (_, h) => String(h))]} rows={data.heat.map((r, i) => [te(`weekday.${WEEKDAYS[i]!}`), ...r])} />,
    },
    {
      key: "handoffs", title: t("handoffs"),
      render: () => (
        <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
          <div className="grid grid-cols-2 gap-4">
            <Link href="/app/calls?view=all" className="group flex flex-col"><p className="text-[13px] text-fg-muted">{t("share")}</p><p className="font-display text-[30px] font-bold leading-9 tracking-[-0.04em] text-fg-strong group-hover:underline group-hover:underline-offset-4">{Math.round(data.transfers.share * 100)}%</p></Link>
            <div className="flex flex-col"><p className="text-[13px] text-fg-muted">{t("answeredByStaff")}</p><p className="font-display text-[30px] font-bold leading-9 tracking-[-0.04em] text-fg-strong">{data.transfers.total ? Math.round((data.transfers.answered / data.transfers.total) * 100) : 0}%</p></div>
          </div>
          <p className="text-xs font-semibold text-fg-muted">{t("reasons")}</p>
          <ul className="-mt-1 flex flex-col gap-1.5">
            {Object.entries(data.transfers.reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <li key={k}><Link href="/app/calls" className="group flex items-center gap-2 text-[13px]">
                <span className="w-40 truncate">{te(`handoffReason.${k}` as "handoffReason.complaint")}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-active"><span className="block h-full rounded-full bg-accent group-hover:bg-accent-hover" style={{ width: `${(v / data.transfers.total) * 100}%` }} /></span>
                <span className="w-8 text-right font-semibold tabular-nums">{v}</span>
              </Link></li>
            ))}
          </ul>
        </div>
      ),
      table: () => <SimpleTable head={[t("reason"), t("callsCount")]} rows={Object.entries(data.transfers.reasons).map(([k, v]) => [te(`handoffReason.${k}` as "handoffReason.complaint"), v])} />,
    },
    {
      key: "byDay", title: t("byDay"),
      render: (big) => <ByDay rows={data.byDay} big={big} />,
      table: () => <SimpleTable head={[t("day"), t("callsCount"), t("leadsCount")]} rows={data.byDay.map((d) => [d.day, d.calls, d.leads])} />,
    },
  ];
  const locked = [t("topics"), t("quality"), t("chats")];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")}>
        <Select size_="sm" value={String(days)} onChange={(e) => router.push(`/app/analytics?days=${e.target.value}`)} className="w-36 max-md:w-auto max-md:flex-1" aria-label={t("period")}>
          {[7, 30].map((n) => <option key={n} value={n}>{t("days", { count: n })}</option>)}
        </Select>
        <Select size_="sm" className="w-36 max-md:w-auto max-md:flex-1" aria-label={t("branch")}><option>{tn("allBranches")}</option>{branches.map((b) => <option key={b.id}>{b.name}</option>)}</Select>
        <Select size_="sm" className="w-32 max-md:w-auto max-md:flex-1" aria-label={t("channel")}><option>{t("allChannels")}</option><option>{t("phone")}</option></Select>
      </PageHeader>
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(272px,1fr)] grid-cols-1 gap-4 overflow-auto px-4 pb-4 pt-1 md:grid-cols-2 xl:grid-cols-3">
        {charts.map((c) => (
          <Panel key={c.key} title={c.title} bodyClassName="overflow-auto" aside={
            <span className="-mr-2 flex">
              <button aria-label={asTable[c.key] ? t("asChart") : t("asTable")} onClick={() => setAsTable((x) => ({ ...x, [c.key]: !x[c.key] }))} title={asTable[c.key] ? t("asChart") : t("asTable")} className="inline-flex size-[30px] items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg">{asTable[c.key] ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}</button>
              <button aria-label={t("expand")} onClick={() => setExpanded(c.key)} title={t("expand")} className="inline-flex size-[30px] items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg"><Expand className="size-4" /></button>
            </span>
          }>
            {asTable[c.key] ? c.table() : c.render(false)}
          </Panel>
        ))}
      </div>
      {/* Недоступные отчёты не занимают место готовых: это сноска, а не три пустые панели */}
      {locked.length > 0 && (
        <section className="shrink-0 px-4 pb-4" aria-label={t("laterSection")}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[var(--radius-card)] border border-line px-3.5 py-2.5 text-[13px]">
            <Lock className="size-3.5 shrink-0 text-fg-faint" aria-hidden />
            <span className="font-medium text-fg-secondary">{t("laterSection")}:</span>
            <span className="text-fg-muted">{locked.join(" · ")}</span>
          </div>
        </section>
      )}
      {expanded && (
        <Sheet open onOpenChange={(v) => !v && setExpanded(null)} title={charts.find((c) => c.key === expanded)!.title} width={Math.min(1100, typeof window !== "undefined" ? window.innerWidth : 1100)}>
          <div className="flex flex-col gap-4">{charts.find((c) => c.key === expanded)!.render(true)}{charts.find((c) => c.key === expanded)!.table()}</div>
        </Sheet>
      )}
    </div>
  );
}

function Funnel({ steps }: { steps: { label: string; value: number; href: string }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  // Заявки приходят и мимо звонков (чат, вручную): доля больше 100% ничего не говорит, её не пишем
  const share = (i: number) => { const from = steps[i - 1]?.value; return from && steps[i]!.value <= from ? Math.round((steps[i]!.value / from) * 100) : null; };
  return (
    <ol className="flex flex-col gap-2.5 px-4 pb-4 pt-1">
      {steps.map((s, i) => (
        <li key={s.label}>
          <Link href={s.href} className="group flex flex-col gap-1">
            <span className="flex items-baseline justify-between text-[13px]"><span className="text-fg-muted">{s.label}</span>
              <span className="tabular-nums"><span className="font-semibold">{s.value}</span>{share(i) != null && <span className="ml-1.5 text-fg-muted">{share(i)}%</span>}</span>
            </span>
            <span className="h-4 overflow-hidden rounded-[5px] bg-active"><span className="block h-full rounded-[5px] bg-accent transition-colors group-hover:bg-accent-hover" style={{ width: `${(s.value / max) * 100}%` }} /></span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function Heatmap({ heat, big }: { heat: number[][]; big: boolean }) {
  const te = useTranslations("enums.weekday");
  const max = Math.max(1, ...heat.flat());
  const hours = big ? Array.from({ length: 24 }, (_, i) => i) : Array.from({ length: 15 }, (_, i) => i + 7);
  return (
    <div className="px-4 pb-4 pt-1">
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `24px repeat(${hours.length}, minmax(0,1fr))` }}>
        <span />
        {hours.map((h) => <span key={h} className="text-center font-mono text-[10px] leading-4 text-fg-muted">{h}</span>)}
        {heat.map((row, d) => (
          <React.Fragment key={d}>
            <span className="text-[11px] leading-5 text-fg-muted">{te(WEEKDAYS[d]!)}</span>
            {hours.map((h) => {
              const v = row[h] ?? 0;
              return <Link key={h} href={`/app/calls?view=all`} title={`${te(WEEKDAYS[d]!)} ${h}:00 — ${v}`} className={cn("rounded-[4px] hover:ring-2 hover:ring-focus", big ? "h-8" : "h-5")} style={{ background: v ? `color-mix(in srgb, var(--accent) ${Math.round(10 + (v / max) * 90)}%, transparent)` : "var(--bg-subtle)" }} />;
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function ByDay({ rows, big }: { rows: { day: string; calls: number; leads: number }[]; big: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.calls));
  const t = useTranslations("analytics");
  return (
    <div className={cn("flex flex-col gap-2 px-4 pb-3.5 pt-1", big ? "h-80" : "h-full min-h-40")}>
    <div className="flex min-h-0 flex-1 items-end gap-[3px]">
      {rows.map((r) => (
        <Link key={r.day} href={`/app/calls?view=all`} title={`${r.day}: ${r.calls} / ${r.leads}`} className="group relative flex h-full flex-1 flex-col justify-end">
          <span className="block w-full rounded-t-[3px] bg-neutral-solid group-hover:bg-[var(--chart-ref)]" style={{ height: `${(r.calls / max) * 100}%` }} />
          <span className="absolute bottom-0 block w-full rounded-t-[3px] bg-accent" style={{ height: `${(r.leads / max) * 100}%` }} />
        </Link>
      ))}
    </div>
      <div className="flex shrink-0 gap-4 text-xs leading-4 text-fg-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-neutral-solid" />{t("callsCount")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />{t("leadsCount")}</span>
      </div>
    </div>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-xs">
      <thead><tr>{head.map((h) => <th key={h} className="sticky top-0 h-8 border-b border-line bg-bg px-2.5 text-left font-medium text-fg-muted first:pl-4">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn("h-8 border-b border-line px-2.5 first:pl-4", typeof c === "number" && "text-right tabular-nums")}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

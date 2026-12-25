"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Download } from "lucide-react";
import { Button, Field, Input, Menu, MenuContent, MenuItem, MenuTrigger, PageHeader, Panel, Pill, Quiet, UsageBar, buttonClass, cn, toast, type Tone } from "@all/ui";
import type { Invoice, Plan, Usage } from "@all/types";
import { buyMinutes, setOverage } from "@/lib/actions";
import { currencyUnit, formatMoney } from "@/lib/format";
import { useFormat } from "@/lib/use-format";
import { SaveBar } from "../shell/save-bar";

/** Цвет только у счёта, который ждёт денег: ради него в таблицу и заходят. Оплаченный — норма, он тихий. */
const DUE: Partial<Record<Invoice["status"], Tone>> = { issued: "warning", overdue: "danger" };

export function BillingView({ usage, plan, plans, invoices, canManage }: { usage: Usage & { forecast: number }; plan: Plan; plans: Plan[]; invoices: Invoice[]; canManage: boolean }) {
  const t = useTranslations("billing");
  const te = useTranslations("enums");
  const ta = useTranslations("assistant");
  const tc = useTranslations("common");
  const { formatDate } = useFormat();
  const router = useRouter();
  const [saved, setSaved] = React.useState({ policy: usage.overagePolicy, cap: String((usage.overageCapMinor ?? 0) / 100) });
  const [policy, setPolicy] = React.useState(saved.policy);
  const [cap, setCap] = React.useState(saved.cap);
  const [saving, startSaving] = React.useTransition();
  // Потолок имеет смысл, только когда за перерасход платят
  const dirty = policy !== saved.policy || (policy === "pay" && cap !== saved.cap);
  const saveOverage = () => startSaving(async () => {
    const r = await setOverage(policy, policy === "pay" ? Math.round(Number(cap) * 100) : undefined);
    if (!r.ok) { toast.error(r.error); return; }
    setSaved({ policy, cap }); toast(tc("saved")); router.refresh();
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} meta={t("period", { from: formatDate(usage.periodStart), to: formatDate(usage.periodEnd) })} />
      <div className="min-h-0 flex-1 overflow-y-auto"><div className="flex min-h-full flex-col gap-4 p-4">
        <div className="grid shrink-0 grid-cols-1 gap-x-6 gap-y-4 rounded-[var(--radius-panel)] border border-line bg-bg px-4 py-3.5 md:grid-cols-3">
          <div className="flex flex-col gap-1"><UsageBar label={t("minutes")} used={usage.minutesUsed} total={usage.minutesTotal} unit={tc("minutes")} forecast={usage.forecast} /><span className="text-xs text-fg-muted">{t("forecast", { count: usage.forecast.toLocaleString("ru-RU") })}</span></div>
          <UsageBar label={t("dialogs")} used={usage.dialogsUsed} total={usage.dialogsTotal} unit="" />
          <UsageBar label={t("lines")} used={usage.linesBusy} total={usage.linesTotal} unit="" />
        </div>
        <div className="grid shrink-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel title={t("current")} aside={<span className="text-[13px] text-fg-muted"><span className="font-semibold text-fg">{formatMoney(plan.priceMinor, plan.currency)}</span> {t("perMonth")}</span>}>
            <div className="flex flex-col gap-3.5 px-4 pb-4">
              <p className="font-display text-[30px] font-bold leading-9 tracking-[-0.04em] text-fg-strong">{plan.name}</p>
              <dl className="grid grid-cols-3 gap-4 text-sm font-medium [&_dt]:font-normal">
                <div><dt className="text-xs text-fg-muted">{t("minutes")}</dt><dd className="tabular-nums">{plan.minutes.toLocaleString("ru-RU")}</dd></div>
                <div><dt className="text-xs text-fg-muted">{t("dialogs")}</dt><dd className="tabular-nums">{plan.aiDialogs.toLocaleString("ru-RU")}</dd></div>
                <div><dt className="text-xs text-fg-muted">{t("lines")}</dt><dd className="tabular-nums">{plan.lines}</dd></div>
              </dl>
              <p className="text-[13px] text-fg-muted">{t("modes")}: {plan.modes.map((m) => ta(`modes.${m}`)).join(", ")}</p>
              {/* Чёрная кнопка одна: сменить тариф. Докупить минуты — действие второго плана */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Menu>
                  <MenuTrigger disabled={!canManage} className={buttonClass({ variant: "primary" })}>{t("change")}</MenuTrigger>
                  <MenuContent align="start">{plans.map((p) => <MenuItem key={p.key} icon={p.key === plan.key ? <Check /> : undefined} onSelect={() => toast(t("changeNote"))}>{p.name} · {formatMoney(p.priceMinor, p.currency)}</MenuItem>)}</MenuContent>
                </Menu>
                <span role="group" aria-label={t("buy")} className="flex flex-wrap items-center gap-x-1">
                  <span className="pr-1 text-[13px] text-fg-muted max-sm:w-full max-sm:pb-1.5">{t("buy")}</span>
                  {([100, 500, 1000] as const).map((n) => (
                    <Button key={n} variant="ghost" className="border border-transparent px-3 tabular-nums max-md:border-line hover:border-line-strong hover:bg-elevated focus-visible:border-line-strong" disabled={!canManage} onClick={async () => { const r = await buyMinutes(n); if (r.ok) { toast.success(t("bought", { number: r.data! })); router.refresh(); } else toast.error(r.error); }}>{t("buyPack", { count: n })}</Button>
                  ))}
                </span>
              </div>
              <p className="text-xs text-fg-muted">{t("cardsSoon")}</p>
            </div>
          </Panel>
          <Panel title={t("overage")}>
            <div className="flex flex-col gap-2 px-4 pb-4 pt-1">
              {(["pay", "stop_ai"] as const).map((p) => (
                <label key={p} className={cn("flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-card)] border px-3.5 text-[13px] font-medium", policy === p ? "border-focus bg-info-bg" : "border-line hover:border-line-strong")}>
                  <input type="radio" name="overage" checked={policy === p} disabled={!canManage} onChange={() => setPolicy(p)} className="size-4 accent-[var(--accent)]" />
                  {p === "pay" ? t("overagePay") : t("overageStop")}
                </label>
              ))}
              {policy === "pay" && <Field label={`${t("overageCap")}, ${currencyUnit(plan.currency)}`}><Input type="number" min={0} value={cap} disabled={!canManage} onChange={(e) => setCap(e.target.value)} className="w-40" /></Field>}
            </div>
          </Panel>
        </div>
        <Panel title={t("invoices")} className="shrink-0" bodyClassName="overflow-x-auto">
          {/* На телефоне период уходит под номер: статус, ради которого сюда заходят, должен быть виден без прокрутки */}
          <table className="w-full text-[13px] md:min-w-[560px] max-md:[&_td:first-child]:pl-4! max-md:[&_td]:px-2! max-md:[&_th:first-child]:pl-4! max-md:[&_th]:px-2!">
            <thead><tr className="[&>th]:h-8 [&>th]:border-b [&>th]:border-line [&>th]:px-4 [&>th]:text-left [&>th]:text-xs [&>th]:font-medium [&>th]:text-fg-muted">
              <th>{t("colNumber")}</th><th className="max-md:hidden">{t("colPeriod")}</th><th className="text-right!">{t("colAmount")}</th><th>{t("colStatus")}</th><th className="w-20 max-md:w-10" />
            </tr></thead>
            <tbody>
              {invoices.length === 0 && <tr><td colSpan={5} className="h-12 px-4 text-fg-muted">{t("noInvoices")}</td></tr>}
              {invoices.map((i) => (
                <tr key={i.id} className="hover:bg-hover [&>td]:h-10 [&>td]:border-b [&>td]:border-line [&>td]:px-4 last:[&>td]:border-b-0">
                  <td className="max-md:py-2"><span className="font-mono text-xs">{i.number}</span><span className="block text-xs text-fg-muted md:hidden">{formatDate(i.periodStart)} — {formatDate(i.periodEnd)}</span></td>
                  <td className="text-fg-muted max-md:hidden">{formatDate(i.periodStart)} — {formatDate(i.periodEnd)}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatMoney(i.amountMinor, i.currency)}</td>
                  <td>{DUE[i.status] ? <Pill tone={DUE[i.status]}>{te(`invoiceStatus.${i.status}`)}</Pill> : <Quiet>{te(`invoiceStatus.${i.status}`)}</Quiet>}</td>
                  <td className="text-right"><a href={`/api/invoices/${i.id}/pdf`} aria-label={`${t("download")} ${i.number}`} className={buttonClass({ variant: "ghost", size: "sm", className: "-mr-3 max-md:mr-0 max-md:px-2" })}><Download aria-hidden /><span className="max-md:hidden">{t("download")}</span></a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        {canManage && <SaveBar className="-mb-4 mt-auto shrink-0 xl:-mx-4 xl:px-4" dirty={dirty} saving={saving} blocked={policy === "pay" && !cap ? t("capRequired") : undefined}
          onSave={saveOverage} onCancel={() => { setPolicy(saved.policy); setCap(saved.cap); }} />}
      </div></div>
    </div>
  );
}

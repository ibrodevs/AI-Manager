"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, KeyRound, ShieldCheck, Trash2, Download, Lock } from "lucide-react";
import { Button, Checkbox, ConfirmDialog, Field, Input, PageHeader, Pill, Select, cn, toast } from "@all/ui";
import type { AuditEntry, Branch, Company, Member } from "@all/types";
import type { ApiKey, NotificationPref, PhoneNumber } from "@/lib/data/types";
import { createApiKey, createNumber, deleteNumber, updateNumber, eraseByPhone, requestExport, revokeApiKey, setLocale, setNotificationPref, updateCompany } from "@/lib/actions";
import { formatDateTime, formatPhone } from "@/lib/format";

import { SessionList, type SessionItem } from "./session-list";
import { TABS, type Tab } from "./tabs";

interface Props {
  sessions?: SessionItem[];
  tab: Tab; company: Company; branches: Branch[]; numbers: PhoneNumber[]; members: Member[]; prefs: Record<string, NotificationPref[]>;
  apiKeys: ApiKey[]; audit: AuditEntry[]; me: Member; isOwner: boolean; locale: string;
}

export function SettingsView(p: Props) {
  const t = useTranslations("settings");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} />
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <nav aria-label={t("title")} className="flex shrink-0 gap-0.5 border-line p-2.5 md:w-52 md:flex-col md:border-r max-md:overflow-x-auto max-md:border-b max-md:[scrollbar-width:none]">
          {TABS.map((x) => (
            <Link key={x} href={`/app/settings/${x}`} aria-current={p.tab === x ? "page" : undefined}
              className={cn("flex h-[34px] shrink-0 items-center rounded-[var(--radius-ui)] px-3 text-[13px]", p.tab === x ? "bg-active font-semibold text-fg" : "font-medium text-fg-secondary hover:bg-hover hover:text-fg")}>
              {t(`tabs.${x}`)}
            </Link>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="max-w-[960px] px-4 py-5 xl:px-6">
            {p.tab === "company" && <CompanyTab {...p} />}
            {p.tab === "branches" && <BranchesTab branches={p.branches} />}
            {p.tab === "notifications" && <NotificationsTab members={p.isOwner ? p.members.filter((m) => !m.disabledAt) : [p.me]} prefs={p.prefs} />}
            {p.tab === "numbers" && <NumbersTab numbers={p.numbers} branches={p.branches} canManage={p.me.role === "owner" || (p.me.role === "admin" && p.me.permissions?.integrations === true)} />}
            {p.tab === "api" && <ApiTab keys={p.apiKeys} canManage={p.isOwner} />}
            {p.tab === "webhooks" && <Locked text={t("webhooksPhase")} />}
            {p.tab === "data" && <DataTab canManage={p.isOwner} />}
            {p.tab === "security" && <SecurityTab audit={p.audit} isOwner={p.isOwner} sessions={p.sessions} />}
          </div>
        </div>
      </div>
    </div>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-3 font-display text-[17px] font-bold leading-6 tracking-[-0.03em]">{children}</h2>;

/**
 * Секция настроек: слева — что это и чем грозит, справа — сами поля (приём Attio).
 * Пояснение слева, а не подписью под полем: его читают один раз, а поля перечитывают.
 */
function Section({ title, about, wide, aside, children }: { title: string; about: string; wide?: boolean; aside?: React.ReactNode; children: React.ReactNode }) {
  const head = (
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <h3 className="min-w-0 flex-1 text-sm font-semibold leading-5">{title}</h3>
        {wide && aside}
      </div>
      <p className={cn("pt-1 text-[13px] leading-[18px] text-pretty text-fg-muted", wide && "max-w-[72ch]")}>{about}</p>
    </div>
  );
  // Таблице колонка в 520 px тесна: у широкой секции пояснение встаёт сверху
  if (wide) return <section className="flex flex-col gap-3 border-b border-line py-5 first:pt-0 last:border-0">{head}{children}</section>;
  return (
    <section className="grid gap-x-8 gap-y-3 border-b border-line py-5 first:pt-0 last:border-0 md:grid-cols-[minmax(200px,264px)_minmax(0,1fr)]">
      {head}
      <div className="grid min-w-0 max-w-[520px] grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}
function Locked({ text }: { text: string }) { return <p className="flex items-center gap-2.5 rounded-[var(--radius-card)] bg-subtle px-4 py-3.5 text-[13px] text-fg-secondary"><Lock className="size-4" />{text}</p>; }

function CompanyTab({ company, me, locale }: Props) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const router = useRouter();
  const [name, setName] = React.useState(company.name);
  const [tz, setTz] = React.useState(company.timezone);
  const [currency, setCurrency] = React.useState(company.currency);
  const [saving, setSaving] = React.useState(false);
  const canEdit = me.role === "owner" || me.role === "admin";
  // Кнопка «Сохранить» горит, только когда есть что сохранять: иначе непонятно, сработало ли нажатие
  const dirty = name !== company.name || tz !== company.timezone || currency !== company.currency;
  const reset = () => { setName(company.name); setTz(company.timezone); setCurrency(company.currency); };

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const r = await updateCompany({ name, timezone: tz, currency });
        setSaving(false);
        if (r.ok) { toast(tc("saved")); router.refresh(); } else toast.error(r.error);
      }}>
      <Section title={t("secCompany")} about={t("secCompanyAbout")}>
        <Field label={t("companyName")} className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} />
        </Field>
        <Field label={t("sphere")} hint={t("sphereLocked")} className="sm:col-span-2">
          <Input value={company.sphere} disabled />
        </Field>
      </Section>

      <Section title={t("secRegion")} about={t("secRegionAbout")}>
        <Field label={t("timezone")}>
          <Select value={tz} onChange={(e) => setTz(e.target.value)} disabled={!canEdit}>
            {["Asia/Bishkek", "Asia/Almaty", "Europe/Moscow", "Asia/Novosibirsk"].map((z) => <option key={z}>{z}</option>)}
          </Select>
        </Field>
        <Field label={t("currency")}>
          <Select value={currency} onChange={(e) => setCurrency(e.target.value as Company["currency"])} disabled={!canEdit}>
            {["KGS", "KZT", "RUB", "USD"].map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
      </Section>

      {/* Язык применяется сразу, поэтому стоит отдельно от полей, которые ждут «Сохранить» */}
      <Section title={t("secLocale")} about={t("secLocaleAbout")}>
        <Field label={t("localeField")}>
          <Select value={locale} onChange={async (e) => { await setLocale(e.target.value as "ru"); router.refresh(); }}>
            <option value="ru">Русский</option>
            <option value="ky">Кыргызча</option>
          </Select>
        </Field>
      </Section>

      {canEdit && (
        <div className="sticky bottom-0 -mx-4 mt-1 flex items-center gap-2.5 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur-sm xl:-mx-6 xl:px-6">
          <Button variant="primary" disabled={!dirty || saving}>{saving ? tc("saving") : tc("save")}</Button>
          {dirty && <Button type="button" variant="ghost" onClick={reset}>{tc("cancel")}</Button>}
          {dirty && <span role="status" className="text-[13px] text-fg-muted">{t("unsaved")}</span>}
        </div>
      )}
    </form>
  );
}

function BranchesTab({ branches }: { branches: Branch[] }) {
  const t = useTranslations("settings");
  const te = useTranslations("enums.weekday");
  return (
    <Section wide title={t("tabs.branches")} about={t("secBranchesAbout")}>
      <table className="w-full max-w-[860px] text-[13px]">
        <thead><tr className="[&>th]:h-8 [&>th]:border-b [&>th]:border-line [&>th]:px-2 [&>th]:text-left [&>th]:text-xs [&>th]:font-medium [&>th]:text-fg-muted"><th>{t("branchName")}</th><th>{t("address")}</th><th>{t("hours")}</th></tr></thead>
        <tbody>{branches.map((b) => (
          <tr key={b.id} className="[&>td]:border-b [&>td]:border-line [&>td]:px-2 [&>td]:py-2 align-top">
            <td className="text-sm font-semibold">{b.name}</td>
            <td><span className="block">{b.address}</span><span className="text-xs text-fg-muted">{b.landmarks}</span></td>
            <td className="text-xs text-fg-secondary">{(Object.entries(b.hours) as [keyof typeof b.hours, [string, string][]][]).map(([d, r]) => <span key={d} className="mr-2 inline-block">{te(d)} {r.length ? `${r[0]![0]}–${r[0]![1]}` : "—"}</span>)}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="max-w-[72ch] text-[13px] text-pretty text-fg-muted">{t("branchesEditHint")} <Link href="/app/knowledge?block=2" className="font-semibold text-link hover:underline">{t("branchesEditLink")}</Link></p>
    </Section>
  );
}

const EVENTS = ["lead_new", "lead_urgent", "complaint", "call_missed", "limit_80", "integration_error", "payment_due", "kb_published"] as const;
const CHANNELS = ["app", "telegram", "email", "push"] as const;
function NotificationsTab({ members, prefs }: { members: Member[]; prefs: Record<string, NotificationPref[]> }) {
  const t = useTranslations("settings");
  const [state, setState] = React.useState(prefs);
  const [who, setWho] = React.useState(members[0]?.userId ?? "");
  const list = state[who] ?? [];
  const toggle = async (kind: string, ch: (typeof CHANNELS)[number], on: boolean) => {
    setState((s) => ({ ...s, [who]: (s[who] ?? []).map((p) => (p.kind === kind ? { ...p, channels: on ? [...p.channels, ch] : p.channels.filter((c) => c !== ch) } : p)) }));
    const r = await setNotificationPref(who, kind, ch, on);
    if (!r.ok) toast.error(r.error);
  };
  return (
    <Section wide title={t("secNotif")} about={t("secNotifAbout")}
      aside={members.length > 1 ? <Select className="w-56" size_="sm" value={who} onChange={(e) => setWho(e.target.value)} aria-label={t("member")}>{members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</Select> : undefined}>
      {/* Матрица не тянется на всю ширину: иначе между событием и флажком полэкрана и строку теряешь */}
      <table className="w-full max-w-[620px] text-[13px]">
        <thead><tr className="[&>th]:h-8 [&>th]:border-b [&>th]:border-line [&>th]:px-2 [&>th]:text-xs [&>th]:font-medium [&>th]:text-fg-muted"><th className="text-left" />{CHANNELS.map((c) => (
          <th key={c} className="w-[92px] text-center">
            {t(`channels.${c}`)}
            {c === "push" && <span className="block text-[11px] font-normal leading-4 text-fg-faint">{t("pushSoon")}</span>}
          </th>
        ))}</tr></thead>
        <tbody>{EVENTS.map((ev) => {
          const p = list.find((x) => x.kind === ev);
          return (
            <tr key={ev} className="[&>td]:h-10 [&>td]:border-b [&>td]:border-line [&>td]:px-2 hover:bg-hover">
              <td>{t(`events.${ev}`)}</td>
              {CHANNELS.map((c) => <td key={c} className="text-center"><Checkbox aria-label={`${t(`events.${ev}`)} — ${t(`channels.${c}`)}`} checked={!!p?.channels.includes(c)} disabled={c === "push"} onChange={(e) => toggle(ev, c, e.target.checked)} className="align-middle" /></td>)}
            </tr>
          );
        })}</tbody>
      </table>
      <p className="max-w-[620px] text-[13px] text-pretty text-fg-muted">{t("notifRepeat")}</p>
    </Section>
  );
}

function NumbersTab({ numbers, branches, canManage }: { numbers: PhoneNumber[]; branches: Branch[]; canManage: boolean }) {
  const t = useTranslations("settings");
  const router = useRouter();
  const [phone, setPhone] = React.useState("");
  const [operator, setOperator] = React.useState("");
  const [branchId, setBranchId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  async function submit(id?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    const payload = { e164: phone.trim(), operator: operator.trim(), branchId: branchId || null };
    const result = id ? await updateNumber(id, payload) : await createNumber(payload);
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    setPhone(""); setOperator(""); setBranchId(""); setEditing(null);
    router.refresh();
  }
  async function remove(id: string) {
    if (busy || !window.confirm("Удалить номер?")) return;
    setBusy(true);
    const result = await deleteNumber(id);
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    router.refresh();
  }
  return (
    <>
      <H>{t("tabs.numbers")}</H>
      {error && <p role="alert" className="mb-3 rounded-[var(--radius-ui)] bg-danger-bg px-3 py-2 text-[13px] text-danger">{error}</p>}
      {canManage && <form className="mb-4 grid gap-3 rounded-[var(--radius-panel)] border border-line p-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); void submit(editing ?? undefined); }}>
        <Field label="Номер (международный формат)"><Input aria-label="Номер (международный формат)" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996555123456" required /></Field>
        <Field label="Оператор"><Input aria-label="Оператор" value={operator} onChange={(e) => setOperator(e.target.value)} placeholder="Название оператора" /></Field>
        <Field label="Филиал"><Select aria-label="Филиал" value={branchId} onChange={(e) => setBranchId(e.target.value)}><option value="">Без филиала</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <div className="flex items-end gap-2"><Button variant="primary" disabled={busy}>{busy ? "Сохранение…" : editing ? "Сохранить" : "Добавить номер"}</Button>{editing && <Button type="button" onClick={() => { setEditing(null); setPhone(""); setOperator(""); setBranchId(""); }}>Отмена</Button>}</div>
      </form>}
      <div className="mb-4 overflow-x-auto rounded-[var(--radius-panel)] border border-line">
        <table className="w-full min-w-[720px] text-left text-[13px]"><thead><tr className="border-b border-line text-xs text-fg-muted [&>th]:h-9 [&>th]:px-4 [&>th]:font-medium [&>th]:whitespace-nowrap"><th>Номер</th><th>Оператор / филиал</th><th>Состояние и переадресация</th><th>Действия</th></tr></thead><tbody>
          {numbers.length === 0 && <tr><td colSpan={4} className="p-4 text-fg-muted">Номеров пока нет. Добавьте номер, чтобы начать настройку линии.</td></tr>}
          {numbers.map((n) => {
            const missing = [!n.operator && "оператор", !n.forwardingDestination && "номер назначения", !n.trunkConfigured && "SIP-линия", !n.forwardingCommand && "подтверждённая команда оператора"].filter(Boolean);
            return <tr key={n.id} className="border-b border-line last:border-b-0 align-top"><td className="whitespace-nowrap px-4 py-3 font-mono font-medium">{formatPhone(n.e164)}</td>
              <td className="px-4 py-3">{n.operator || "Не указан"}<br /><span className="text-fg-muted">{branches.find((b) => b.id === n.branchId)?.name || "Без филиала"}</span></td>
              <td className="px-4 py-3"><Pill tone={n.connectionStatus === "verified" ? "success" : "neutral"}>{n.connectionStatus === "verified" ? "Подключение проверено" : n.connectionStatus === "pending" ? "Настройка ожидается" : "Номер добавлен"}</Pill>
                <p className="mt-1.5 text-xs text-pretty text-fg-muted">{missing.length ? `Для переадресации нужны: ${missing.join(", ")}.` : `Номер назначения: ${n.forwardingDestination}. Команда: ${n.forwardingCommand}. Введите её на вашем телефоне и проверьте входящий звонок.`}</p>
              </td><td className="px-4 py-3">{canManage && <div className="flex gap-2"><Button type="button" size="sm" onClick={() => { setEditing(n.id); setPhone(n.e164); setOperator(n.operator ?? ""); setBranchId(n.branchId ?? ""); setError(""); }}>Изменить</Button><Button type="button" size="sm" disabled={busy} onClick={() => void remove(n.id)}>Удалить</Button></div>}</td></tr>;
          })}
        </tbody></table>
      </div>
      <p className="text-[13px] text-pretty text-fg-muted">Добавление номера не подключает телефонию. Администратор телефонии должен выдать номер назначения, настроить SIP/Asterisk и подтвердить формат команды у оператора. После настройки проверьте входящий звонок.</p>
    </>
  );
}

function ApiTab({ keys, canManage }: { keys: ApiKey[]; canManage: boolean }) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [shown, setShown] = React.useState<string>();
  return (
    <Section wide title={t("tabs.api")} about={t("secApiAbout")}>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await createApiKey(name, ["leads:read", "calls:read"]); if (r.ok) { setShown(r.data); setName(""); router.refresh(); } else toast.error(r.error); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("apiName")} className="w-64" disabled={!canManage} />
        <Button variant="primary" icon={<KeyRound />} disabled={!canManage || name.length < 2}>{t("apiCreate")}</Button>
      </form>
      {shown && (
        <div className="rounded-[var(--radius-card)] bg-warning-bg p-3.5">
          <p className="mb-1.5 text-[13px] text-warning">{t("apiShownOnce")}</p>
          <div className="flex gap-1.5"><Input readOnly value={shown} className="font-mono" /><Button size="icon" aria-label={tc("copy")} onClick={() => { void navigator.clipboard.writeText(shown); toast(tc("copied")); }}><Copy /></Button></div>
        </div>
      )}
      <ul className="max-w-[860px] rounded-[var(--radius-panel)] border border-line">
        {keys.length === 0 && <li className="px-4 py-5 text-center text-[13px] text-fg-muted">{t("apiEmpty")}</li>}
        {keys.map((k) => (
          <li key={k.id} className="flex min-h-11 items-center gap-3 border-b border-line px-4 py-2 text-[13px] last:border-b-0">
            <span className="flex-1 font-medium">{k.name}</span><span className="font-mono text-xs text-fg-muted">{k.prefix}…</span><span className="text-xs text-fg-muted">{k.scopes.join(", ")}</span>
            {k.revokedAt ? <Pill tone="neutral">{t("apiRevoked")}</Pill> : <Button size="sm" variant="ghost" disabled={!canManage} onClick={async () => { await revokeApiKey(k.id); router.refresh(); }}>{t("apiRevoke")}</Button>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function DataTab({ canManage }: { canManage: boolean }) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [phone, setPhone] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);
  if (!canManage) return <Locked text={tc("noAccessHint")} />;
  return (
    <div>
      <Section title={t("export")} about={t("exportAbout")}>
        <div className="sm:col-span-2">
          <Button icon={<Download />} onClick={async () => { const r = await requestExport(); if (r.ok) { if (r.data?.url) window.location.assign(r.data.url); else toast(t("exportQueued")); } else toast.error(r.error); }}>{t("export")}</Button>
        </div>
      </Section>

      <Section title={t("eraseByPhone")} about={t("eraseAbout")}>
        <div className="flex gap-2 sm:col-span-2">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t("erasePh")} aria-label={t("eraseByPhone")} className="w-64" />
          <Button variant="danger" icon={<Trash2 />} disabled={phone.length < 6} onClick={() => setConfirm(true)}>{t("erase")}</Button>
        </div>
      </Section>

      <Section title={t("deleteCompany")} about={t("deleteAbout")}>
        <p className="text-[13px] text-pretty text-fg-secondary sm:col-span-2">{t("deleteCompanyHint")}</p>
      </Section>

      <ConfirmDialog open={confirm} onOpenChange={setConfirm} danger title={t("eraseByPhone")} description="Аудио, расшифровки и сообщения будут удалены безвозвратно." confirmLabel={t("erase")} cancelLabel={tc("cancel")}
        onConfirm={async () => { const r = await eraseByPhone(phone); if (r.ok) { toast(t("erasedOk")); setPhone(""); } else toast.error(r.error); }} />
    </div>
  );
}

function SecurityTab({ audit, isOwner, sessions }: { audit: AuditEntry[]; isOwner: boolean; sessions?: SessionItem[] }) {
  const t = useTranslations("settings");
  const [q, setQ] = React.useState("");
  const rows = audit.filter((a) => !q || `${a.actorName} ${a.action} ${a.entity} ${a.detail ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <Section title={t("twofa")} about={t("twofaAbout")}>
        <p className="flex items-center gap-2 text-[13px] sm:col-span-2">
          <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
          <span className="font-semibold">{sessions && !isOwner ? t("twofaOptional") : t("twofaOn")}</span>
        </p>
      </Section>

      <Section title={t("sessions")} about={t("sessionsAbout")} wide>
        {sessions ? <SessionList sessions={sessions} /> : <p className="text-[13px] text-fg-muted">{t("sessionListUnavailable")}</p>}
      </Section>

      {isOwner && (
        <Section title={t("audit")} about={t("auditAbout")} wide
          aside={<Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Фильтр" aria-label={t("audit")} size_="sm" className="w-56 shrink-0" />}>
          <table className="w-full text-[13px]">
            <thead><tr className="[&>th]:h-8 [&>th]:border-b [&>th]:border-line [&>th]:px-2 [&>th]:text-left [&>th]:text-xs [&>th]:font-medium [&>th]:text-fg-muted"><th>{t("auditCols.time")}</th><th>{t("auditCols.actor")}</th><th>{t("auditCols.action")}</th><th>{t("auditCols.entity")}</th><th>{t("auditCols.detail")}</th></tr></thead>
            <tbody>{rows.map((a) => <tr key={a.id} className="[&>td]:h-10 [&>td]:border-b [&>td]:border-line [&>td]:px-2"><td className="whitespace-nowrap text-fg-muted">{formatDateTime(a.createdAt)}</td><td>{a.actorName}</td><td className="font-mono text-xs">{a.action}</td><td>{a.entity}</td><td className="text-fg-secondary">{a.detail}</td></tr>)}</tbody>
          </table>
        </Section>
      )}
    </div>
  );
}

"use client";

import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { companyStates, roleLabels, type ControlIdentity } from "./control-types";

const input = "rounded-lg border border-line bg-surface px-3 py-2 text-sm";
const button = "rounded-lg border border-line px-3 py-2 text-sm enabled:hover:bg-muted disabled:opacity-40";
const frame = "space-y-3 rounded-xl border border-line p-4";
const nav = "flex flex-wrap items-end gap-2";
type Company = { id: string; name: string; sphere: string; status: string; archived: boolean };
type CompanyPage = { items: Company[]; nextOffset: number | null };
type Account = { id: number; username: string; active: boolean; staff: boolean; roles?: string[] };
type Event = { action: string; created_at: string; target_id?: string; outcome?: string };
type PlanAssignment = { assigned: boolean; planCode?: string; planVersion?: number; revision?: number; active?: boolean };
type Membership = { companyId: string; name: string; role: string };

async function bff<T>(route: string, method = "GET", data?: object): Promise<T> {
  const response = await fetch("/api/platform-management/control/" + route, {
    method, headers: { Accept: "application/json", ...(data ? { "Content-Type": "application/json" } : {}) },
    body: data ? JSON.stringify(data) : undefined, cache: "no-store",
  });
  const body = await response.json() as { result?: T; detail?: string; fields?: { reason?: string[] } };
  if (!response.ok || body.result === undefined)
    throw new Error(body.fields?.reason?.[0] || body.detail || "Не удалось выполнить действие.");
  return body.result;
}

function TextField({ label, value, set, minLength, maxLength = 100, required = false }: {
  label: string; value: string; set: (next: string) => void; minLength?: number; maxLength?: number; required?: boolean;
}) {
  return <label className="flex min-w-44 flex-1 flex-col gap-1 text-sm">{label}
    <input className={input} value={value} onChange={e => set(e.target.value)} minLength={minLength} maxLength={maxLength} required={required} />
  </label>;
}

const subscribe = () => () => {};
const rows = (items: Event[]) => <ul className="list-inside list-disc text-sm">
  {items.map((row, i) => <li key={i}>{row.action} · {new Date(row.created_at).toLocaleString("ru-RU")}{row.target_id ? ` · ${row.target_id}` : ""}</li>)}
</ul>;

export function ControlWorkspace({ current }: { current: ControlIdentity }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const can = (capability: string) => current.capabilities.includes(capability);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [companies, setCompanies] = useState<CompanyPage | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [history, setHistory] = useState<Event[] | null>(null);
  const [assignment, setAssignment] = useState<PlanAssignment | null>(null);
  const [username, setUsername] = useState("");
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [memberships, setMemberships] = useState<Membership[] | null>(null);
  const [audit, setAudit] = useState<Event[] | null>(null);
  const [integrationId, setIntegrationId] = useState("");
  const [integrations, setIntegrations] = useState<{ items: { key: string; status: string; errors24h: number }[]; queueIssues: {status: string; total: number}[] } | null>(null);

  const blocked = !ready || pending;
  const missing = reason.trim().length < 8;
  const doIt = async (work: () => Promise<void>, message = "") => {
    setError(""); setNotice(""); setPending(true);
    try { await work(); setNotice(message); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось выполнить действие."); }
    finally { setPending(false); }
  };
  const run = (work: () => Promise<void>, message = "") => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); void doIt(work, message);
  };
  const lookCompanies = async (offset = 0) => {
    const q = new URLSearchParams({ query, offset: String(offset) });
    if (status) q.set("status", status);
    setCompanies(await bff<CompanyPage>("companies/?" + q));
    setHistory(null); setAssignment(null); setCompany(null);
  };
  const showCompany = async (item: Company) => {
    setHistory(null); setAssignment(null);
    const found = await bff<Company>("companies/" + item.id + "/");
    setCompany(found);
    setIntegrationId(found.id);
  };
  const showAccounts = async () => {
    setAccounts((await bff<{ items: Account[] }>("accounts/", "POST", { query: username, reason })).items);
    setAccount(null); setMemberships(null);
  };
  const mutateAccount = async (area: string, method: string, value: object, message: string) => {
    if (account) await doIt(async () => {
      const result = await bff<Account & { revoked?: number }>(`accounts/${account.id}/${area}/`, method, { reason, ...value });
      if (typeof result.active === "boolean" || result.roles) {
        const next = { ...account, ...(typeof result.active === "boolean" ? { active: result.active } : {}), ...(result.roles ? { roles: result.roles } : {}) };
        setAccount(next); setAccounts(old => old?.map(item => item.id === next.id ? next : item) ?? null);
      }
    }, message);
  };
  const action = (label: ReactNode, click: () => void, withReason = false) =>
    <button type="button" className={button} disabled={blocked || (withReason && missing)} onClick={click}>{label}</button>;

  return <div className="space-y-4">
    <h1 className="font-display text-3xl">Компании и доступ</h1>
    <div className={frame}>
      <TextField label="Основание операции" set={setReason} value={reason} minLength={8} maxLength={150} />
      <p className="text-xs text-fg-muted">Для защищённых действий укажите номер обращения или краткое основание. Не вводите контакты, секреты или персональные данные.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
    </div>
    {can("company.directory") && <section className={frame}>
      <h2 className="text-lg font-semibold">Компании</h2>
      <form className={nav} onSubmit={run(() => lookCompanies())}>
        <TextField label="Название компании" value={query} set={setQuery} />
        <label className="flex flex-col gap-1 text-sm">Статус компании<select className={input} value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Все</option>{Object.entries(companyStates).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <button className={button} disabled={blocked}>Найти компании</button>
      </form>
      {companies && <ul className="space-y-2">
        {!companies.items.length && <li className="text-sm">Компании не найдены.</li>}
        {companies.items.map(item => <li key={item.id}>{action(item.name, () => void doIt(() => showCompany(item)))} <span className="text-sm">{companyStates[item.status]}</span></li>)}
      </ul>}
      {companies?.nextOffset != null && action("Следующая страница", () => void doIt(() => lookCompanies(companies.nextOffset!)))}
      {company && <div className={frame}>
        <h3 className="font-semibold">{company.name}</h3><p className="text-sm">Статус: {companyStates[company.status] ?? company.status} · Сфера: {company.sphere}</p>
        <p className="break-all text-xs">ID: {company.id}</p>
        <div className={nav}>
          {can("company.status") && !company.archived && ["active","suspended"].includes(company.status) &&
            action(company.status === "active" ? "Заблокировать компанию" : "Разблокировать компанию", () => void doIt(async () => {
              const next = await bff<Company>(`companies/${company.id}/`, "PATCH", { status: company.status === "active" ? "suspended" : "active", reason });
              setCompany(next); setCompanies(old => old ? { ...old, items: old.items.map(item => item.id === next.id ? next : item) } : old);
            }, "Статус компании обновлён."), true)}
          {can("plans.inspect") && action("Назначенные условия тарифа", () => void doIt(async () => {
            setAssignment(await bff<PlanAssignment>(`companies/${company.id}/plan/`, "POST", { reason }));
          }), true)}
          {can("company.history") && action("Открыть разрешённую историю", () => void doIt(async () => {
            const data = await bff<{ tenantEvents: Event[]; statusChanges: Event[] }>(`companies/${company.id}/history/`, "POST", { reason });
            setHistory([...data.statusChanges, ...data.tenantEvents]);
          }), true)}
        </div>
        {history && (history.length ? rows(history) : <p>Событий нет.</p>)}
        {assignment && <p className="text-sm">{assignment.assigned
          ? `Тариф ${assignment.planCode}, версия ${assignment.planVersion}, ревизия ${assignment.revision} · ${assignment.active ? "Действует" : "Не действует"}`
          : "Условия тарифа не назначены."}</p>}
      </div>}
    </section>}
    {can("account.directory") && <section className={frame}>
      <h2 className="text-lg font-semibold">Учётные записи</h2>
      <form className={nav} onSubmit={run(showAccounts)}>
        <TextField label="Поиск учётной записи" value={username} set={setUsername} minLength={3} required />
        <button className={button} disabled={blocked || missing}>Найти учётные записи</button>
      </form>
      {accounts && <ul className="space-y-2">
        {!accounts.length && <li className="text-sm">Учётные записи не найдены.</li>}
        {accounts.map(item => <li key={item.id}>{action(item.username, () => { setAccount(item); setRoles(item.roles ?? []); setMemberships(null); })}</li>)}
      </ul>}
      {account && <div className={frame}>
        <h3 className="font-semibold">{account.username}</h3><p className="text-sm">Аккаунт: {account.active ? "активен" : "заблокирован"}</p>
        <div className={nav}>
          {can("account.memberships") && action("Компании пользователя", () => void doIt(async () => {
            setMemberships((await bff<{ items: Membership[] }>(`accounts/${account.id}/memberships/`, "POST", { reason })).items);
          }), true)}
          {can("account.revoke") && (can("account.roles") || !account.staff) && !account.roles?.includes("platform_owner") &&
            action("Завершить сеансы", () => void mutateAccount("sessions/revoke", "POST", {}, "Сеансы завершены."), true)}
          {can("account.status") && !account.roles?.includes("platform_owner") &&
            action(account.active ? "Заблокировать аккаунт" : "Разблокировать аккаунт",
              () => void mutateAccount("state", "PATCH", { active: !account.active }, "Статус аккаунта обновлён."), true)}
        </div>
        {memberships && <ul className="space-y-1 text-sm">{memberships.length ? memberships.map(item => <li key={item.companyId}>{item.name} · {item.role}</li>) : <li>Привязанных компаний нет.</li>}</ul>}
        {can("account.roles") && account.staff && !account.roles?.includes("platform_owner") &&
          <fieldset className={frame} disabled={blocked}><legend className="text-sm">Внутренние роли</legend>
            <div className={nav}>{Object.entries(roleLabels).filter(([code]) => code !== "platform_owner").map(([code, label]) =>
              <label key={code} className="text-sm"><input type="checkbox" checked={roles.includes(code)}
                onChange={e => setRoles(e.target.checked ? [...roles, code] : roles.filter(x => x !== code))} /> {label}</label>)}</div>
            {action("Сохранить права", () => void mutateAccount("roles", "PUT", { roles }, "Права сохранены."), true)}
          </fieldset>}
      </div>}
    </section>}
    {can("control.integrations") && <section className={frame}>
      <h2 className="text-lg font-semibold">Интеграции и ошибки</h2>
      <form className={nav} onSubmit={run(async () => {
        setIntegrations(await bff<NonNullable<typeof integrations>>("integrations/", "POST", { companyId: integrationId, reason }));
      })}><TextField label="ID компании для диагностики" value={integrationId} set={setIntegrationId} minLength={36} maxLength={36} required />
        <button className={button} disabled={blocked || missing}>Открыть диагностику</button>
      </form>
      {integrations && <>
        <ul className="text-sm">{integrations.items.length ? integrations.items.map((item, i) => <li key={i}>{item.key} · {item.status} · Ошибок за сутки: {item.errors24h}</li>) : <li>Интеграции не зарегистрированы.</li>}</ul>
        <p className="text-sm">Очередь фоновых задач: {integrations.queueIssues.length ? integrations.queueIssues.map(item => `${item.status}: ${item.total}`).join(", ") : "нет сохранённых проблем."}</p>
      </>}
      <p className="text-xs text-fg-muted">Это сохранённые показатели; внешнее подключение и исходные логи не проверяются.</p>
    </section>}
    {can("control.audit") && <section className={frame}>
      <h2 className="text-lg font-semibold">Аудит внутренних операций</h2>
      {action("Открыть аудит", () => void doIt(async () => setAudit((await bff<{ items: Event[] }>("audit/", "POST", { reason })).items)), true)}
      {audit && (audit.length ? rows(audit) : <p>Операции не зарегистрированы.</p>)}
    </section>}
  </div>;
}

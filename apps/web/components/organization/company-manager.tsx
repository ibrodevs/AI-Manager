"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { DEMO_ACCOUNT_PATH, DEMO_IMPORT_PATH, DEMO_WORKSPACES_PATH } from "@/lib/identity-return";
import { navigateAfterWorkspaceChange } from "@/lib/organization-navigation";
import { Button, Input, Select } from "@all/ui";
import { archiveOrganization, requestOrganizationDeletion, saveOrganization, selectOrganization, updateOrganizationLogo } from "@/lib/organization-actions";
import type { OrgCompany, Page } from "@/lib/organization-types";
import { caption, FormField, grid, HoursFields, hoursData, Notice, panel, roles } from "./organization-fields";

const SPHERES = { autoservice: "Автосервис", salon: "Салон", clinic: "Клиника", dental: "Стоматология", service: "Услуги", polyclinic: "Поликлиника", other: "Другое" };

export function PageLinks({ path, search, offset, page, group, demoImport = false }: { path: string; search: string; offset: number; page: Page<unknown>; group?: string; demoImport?: boolean }) {
  const href = (next: number) => path + "?" + new URLSearchParams({ search, offset: String(next), ...(group ? { view: group } : {}), ...(demoImport ? { continue: "demo-import" } : {}) });
  return <nav aria-label="Страницы результатов" className="flex items-center gap-3 text-sm">
    {!!page.previous && <Link href={href(Math.max(0, offset - 20))} className="underline">Назад</Link>}
    <span className={caption}>Всего: {page.count}</span>
    {!!page.next && <Link href={href(offset + 20)} className="underline">Дальше</Link>}
  </nav>;
}

export function SearchBox({ path, search, group, children, demoImport = false }: { path: string; search: string; group?: string; children?: React.ReactNode; demoImport?: boolean }) {
  return <form action={path} className="flex flex-wrap items-end gap-2">
    {demoImport && <input type="hidden" name="continue" value="demo-import" />}
    {group && <input type="hidden" name="view" value={group} />}
    <FormField label="Поиск">{(id) => <Input id={id} name="search" defaultValue={search} maxLength={100} className="w-56 max-w-full" />}</FormField>
    <Button type="submit">Найти</Button>
    {!!search && <Link href={demoImport ? DEMO_WORKSPACES_PATH : group ? `${path}?view=${group}` : path} className="self-center text-xs underline">Сбросить</Link>}
    {children}
  </form>;
}

export function CompanyForm({ company, onSaved, demoImport = false }: { company?: OrgCompany; onSaved?: (company: OrgCompany) => void; demoImport?: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [hasLogo, setHasLogo] = useState(company?.hasLogo ?? false);
  const [logoVersion, setLogoVersion] = useState(0);
  const readOnly = !!company && (company.role !== "owner" || !!company.archivedAt);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(""); setStatus("");
    let hours;
    try { hours = hoursData(form); }
    catch (err) { setError(err instanceof Error ? err.message : "Проверьте график."); return; }
    const read = (key: string) => String(form.get(key) || "").trim();
    start(async () => {
      const payload = {
        name: read("name"), sphere: read("sphere"), timezone: read("timezone"), currency: read("currency"), country: read("country").toUpperCase(),
        contactEmail: read("email"), contactPhone: read("phone"), hours,
        settings: { language: read("language"), notificationsEnabled: form.has("notifications") },
      };
      const response = await saveOrganization(payload, company?.id ?? null);
      if (!response.ok) { setError(response.error); return; }
      setStatus(company ? "Реквизиты сохранены." : "Компания создана.");
      onSaved?.(response.data);
      if (!company) { navigateAfterWorkspaceChange(demoImport ? DEMO_IMPORT_PATH : "/app/settings/company"); return; }
      router.refresh();
    });
  }
  function setLogo(form: FormData | null) {
    setError(""); setStatus("");
    start(async () => {
      if (!company) return;
      const response = await updateOrganizationLogo(company.id, form);
      if (!response.ok) { setError(response.error); return; }
      setHasLogo(!!form);
      setLogoVersion((n) => n + 1);
      setStatus(form ? "Логотип сохранён." : "Логотип удалён.");
      router.refresh();
    });
  }
  return <section className={`${panel} space-y-4`}>
    <h2 className="font-display text-lg">{company ? "Реквизиты компании" : "Создание компании"}</h2>
    {company && !readOnly && <Link href="/onboarding" className="inline-block text-sm underline">Продолжить пошаговую настройку компании</Link>}
    {company?.organization && <p className={caption}>Организация сети: {company.organization.name}</p>}
    {readOnly && <p className={caption}>Редактирование этих реквизитов доступно собственнику активной компании.</p>}
    {!company && <p className={caption}>Сначала подтвердите контакт и двухфакторный вход в <Link href={demoImport ? DEMO_ACCOUNT_PATH : "/account"} className="underline">настройках аккаунта</Link>.</p>}
    <form method="post" onSubmit={submit} className="space-y-4">
      <fieldset disabled={readOnly || busy} className={grid}>
        <FormField label="Название компании">{(id) => <Input id={id} name="name" required maxLength={160} defaultValue={company?.name} />}</FormField>
        <FormField label="Сфера деятельности">{(id) => <Select id={id} name="sphere" defaultValue={company?.sphere ?? "other"}>{Object.entries(SPHERES).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</Select>}</FormField>
        <FormField label="Код страны ISO">{(id) => <Input id={id} name="country" defaultValue={company?.country || "KG"} minLength={2} maxLength={2} pattern="[A-Za-z]{2}" placeholder="KG" />}</FormField>
        <FormField label="Часовой пояс IANA">{(id) => <Input id={id} name="timezone" required maxLength={64} defaultValue={company?.timezone || "Asia/Bishkek"} placeholder="Asia/Bishkek" />}</FormField>
        <FormField label="Валюта">{(id) => <Select id={id} name="currency" defaultValue={company?.currency || "KGS"}>{["KGS", "KZT", "RUB", "USD"].map((c) => <option key={c}>{c}</option>)}</Select>}</FormField>
        <FormField label="Email компании">{(id) => <Input id={id} name="email" type="email" maxLength={254} defaultValue={company?.contactEmail ?? ""} />}</FormField>
        <FormField label="Телефон компании">{(id) => <Input id={id} name="phone" type="tel" maxLength={20} defaultValue={company?.contactPhone ?? ""} placeholder="+996…" />}</FormField>
        <FormField label="Язык компании">{(id) => <Select id={id} name="language" defaultValue={company?.settings?.language === "ky" ? "ky" : "ru"}><option value="ru">Русский</option><option value="ky">Кыргызча</option></Select>}</FormField>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notifications" defaultChecked={company?.settings?.notificationsEnabled !== false} /> Уведомления компании включены</label>
      </fieldset>
      <HoursFields value={company?.hours} disabled={readOnly || busy} />
      {!readOnly && <Button type="submit" variant="primary" loading={busy}>{company ? "Сохранить реквизиты" : "Создать компанию"}</Button>}
    </form>
    {company && <div className="space-y-2 border-t border-line pt-3">
      <h3 className="text-sm font-medium">Логотип компании</h3>
      {hasLogo && <Image unoptimized alt="Текущий логотип компании" width="80" height="80" className="size-20 rounded-md border border-line object-contain" src={`/api/organization/logo?company=${company.id}&v=${logoVersion}`} />}
      {!readOnly && <form method="post" onSubmit={(e) => { e.preventDefault(); setLogo(new FormData(e.currentTarget)); }} className="flex flex-wrap items-end gap-2">
        <FormField label="Файл логотипа">{(id) => <Input id={id} name="logo" type="file" accept="image/png,image/jpeg" required />}</FormField>
        <Button type="submit" disabled={busy}>Загрузить логотип</Button>
        {hasLogo && <Button type="button" disabled={busy} onClick={() => setLogo(null)}>Удалить логотип</Button>}
      </form>}
      <p className={caption}>PNG или JPEG до 1 МБ.</p>
    </div>}
    <Notice error={error} status={status} />
  </section>;
}

function DeletionRequest({ company }: { company: OrgCompany }) {
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(!!company.deletionRequestedAt);
  if (submitted) return <p role="status" className={caption}>Запрос на удаление ожидает проверки политики хранения. Данные не удалены.</p>;
  return <details>
    <summary className="cursor-pointer text-sm">Запросить удаление</summary>
    <div className="mt-2 space-y-2">
      <p className={caption}>Нужно недавнее подтверждение 2FA. Запрос передаётся на проверку сроков хранения; он не удаляет данные немедленно. Восстановление компании отменяет запрос.</p>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> Подтверждаю запрос на удаление этой компании</label>
      <Button type="button" disabled={!confirm || busy} onClick={() => start(async () => {
        const r = await requestOrganizationDeletion(company.id);
        if (!r.ok) { setError(r.error); return; }
        setSubmitted(r.data.status === "pending_retention_review");
      })}>Отправить запрос на удаление</Button>
      <Notice error={error} />
    </div>
  </details>;
}
export function CompanyDirectory({ page, currentId, search, offset, canCreate = true, demoImport = false }: { page: Page<OrgCompany>; currentId?: string; search: string; offset: number; canCreate?: boolean; demoImport?: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  return <div className="space-y-4">
    <SearchBox demoImport={demoImport} path="/workspaces" search={search}>{canCreate && <Button type="button" variant="primary" onClick={() => setShowCreate((old) => !old)}>{showCreate ? "Скрыть форму" : "Новая компания"}</Button>}</SearchBox>
    {showCreate && <CompanyForm demoImport={demoImport} />}
    {page.results.length === 0 && <p className={caption}>{search ? "Подходящих компаний не найдено." : "У вас нет доступных компаний. Создайте свою или откройте приглашение от собственника."}</p>}
    <Notice error={error} status={status} />
    <ul className="space-y-2">
      {page.results.map((company) => <li key={company.id} className={`${panel} flex flex-wrap items-center justify-between gap-3`}>
        <div className="min-w-0"><h2 className="break-words font-medium">{company.name}</h2><p className={caption}>{roles[company.role]} · {company.archivedAt ? "В архиве" : company.id === currentId ? "Текущая компания" : company.timezone}</p></div>
        {company.archivedAt && company.role === "owner" ?
          <div className="max-w-md space-y-2"><Button type="button" disabled={busy} onClick={() => { setError(""); setStatus(""); start(async () => {
            const r = await archiveOrganization(company.id, true);
            if (!r.ok) { setError(r.error); return; }
            setStatus("Компания восстановлена.");
            router.refresh();
          }); }}>Восстановить</Button><DeletionRequest key={company.deletionRequestedAt ?? "not-requested"} company={company} /></div>
          : !company.archivedAt && (demoImport
            ? company.role === "owner" && <form method="post" action="/api/demonstration/workspace">
              <input type="hidden" name="companyId" value={company.id} />
              <Button type="submit">Выбрать компанию для переноса</Button>
            </form>
            : <Button type="button" disabled={busy} onClick={() => { setError(""); setStatus(""); start(async () => {
            const r = await selectOrganization(company.id);
            if (!r.ok) { setError(r.error); return; }
            // Full navigation prevents the previous tenant's server-component or realtime cache from remaining in the browser.
            navigateAfterWorkspaceChange("/app");
          }); }}>Открыть компанию</Button>)}
      </li>)}
    </ul>
    <PageLinks demoImport={demoImport} path="/workspaces" search={search} offset={offset} page={page} />
  </div>;
}

export function CompanyArchive({ company }: { company: OrgCompany }) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  if (company.role !== "owner" || company.archivedAt) return null;
  return <section className={`${panel} space-y-2`}>
    <h2 className="font-display text-lg">Архив компании</h2>
    <p className={caption}>Компания исчезнет из активных кабинетов, но данные сохранятся. Её можно восстановить из списка компаний. Архивирование не удаляет данные окончательно.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Подтверждаю архивирование</label>
    <Button type="button" disabled={!confirmed || busy} onClick={() => start(async () => {
      const r = await archiveOrganization(company.id, false);
      if (!r.ok) { setError(r.error); return; }
      navigateAfterWorkspaceChange("/workspaces");
    })}>Архивировать компанию</Button>
    <Notice error={error} />
  </section>;
}

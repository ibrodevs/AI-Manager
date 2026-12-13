"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { navigateAfterWorkspaceChange } from "@/lib/organization-navigation";
import { Button, Input, PageHeader, Select } from "@all/ui";
import type { MemberRole } from "@all/types";
import { confirmOrganizationTransfer, createOrganizationInvitation, removeOrganizationMember, revokeOrganizationInvitation, saveOrganizationMember, startOrganizationTransfer } from "@/lib/organization-actions";
import type { OrgAudit, OrgInvitation, OrgMember, OrgOptions, Page } from "@/lib/organization-types";
import { PageLinks, SearchBox } from "./company-manager";
import { caption, FormField, grid, HoursFields, hoursData, Notice, Options, panel, roles } from "./organization-fields";

const path = "/app/team";
const assignmentRoles = ["admin", "staff", "accountant"] as const;
type View = "members" | "invitations" | "audit";
type Data = { view: "members"; page: Page<OrgMember> } | { view: "invitations"; page: Page<OrgInvitation> } | { view: "audit"; page: Page<OrgAudit> };
const invites = /^\/invite\/[a-f0-9-]{36}\.[a-zA-Z0-9_-]{24,300}$/i;

function RoleField({ value = "staff" }: { value?: Exclude<MemberRole, "owner"> }) {
  return <FormField label="Роль">{(id) => <Select id={id} name="role" defaultValue={value}>{assignmentRoles.map((role) => <option key={role} value={role}>{roles[role]}</option>)}</Select>}</FormField>;
}
function RoleGuide() {
  return <details className={panel}>
    <summary className="cursor-pointer text-sm font-medium">Права ролей</summary>
    <ul className="mt-2 space-y-1 text-xs text-fg-muted">
      <li>Собственник: управление компанией, командой, публикацией базы знаний, тарифами и данными.</li>
      <li>Администратор: операционная работа; изменения базы знаний и интеграций только с выданным разрешением.</li>
      <li>Сотрудник: только назначенные ему заявки, записи, звонки и материалы к ним.</li>
      <li>Бухгалтер: только тариф, счета и доступные финансовые данные.</li>
      <li>Роли платформы выдаются отдельно; доступ суперадминистратора не передаётся через команду компании.</li>
    </ul>
  </details>;
}

function InviteCreate({ companyId, options }: { companyId: string; options: OrgOptions }) {
  const [busy, start] = useTransition();
  const [invite, setInvite] = useState<OrgInvitation>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(""); setStatus(""); setInvite(undefined);
    start(async () => {
      const sent = await createOrganizationInvitation(companyId, {
        email: String(data.get("email") || "").trim(), role: data.get("role") as OrgInvitation["role"], branchIds: data.getAll("branches").map(String),
        delivery: options.emailInvitations && data.get("delivery") === "email" ? "email" : "manual",
      });
      if (!sent.ok) { setError(sent.error); return; }
      setInvite(sent.data);
      setStatus(sent.data.delivery === "smtp_accepted" ? "Почтовый сервер принял письмо. Доставка в ящик не подтверждена."
        : sent.data.delivery === "queued" ? "Приглашение поставлено в очередь. Доставка не подтверждена."
        : "Приглашение создано. Письмо не отправлялось.");
    });
  }
  const invitePath = invite?.inviteUrl && invites.test(invite.inviteUrl) ? invite.inviteUrl : undefined;
  return <div className={`${panel} space-y-3`}>
    <h2 className="font-display text-lg">Пригласить сотрудника</h2>
    <form onSubmit={submit} className="space-y-3">
      <fieldset className={grid} disabled={busy}>
        <FormField label="Email сотрудника">{(id) => <Input id={id} name="email" type="email" required maxLength={254} />}</FormField>
        <RoleField />
        {options.emailInvitations && <FormField label="Способ приглашения">{(id) => <Select id={id} name="delivery" defaultValue="manual"><option value="manual">Вручную, по ссылке</option><option value="email">Письмо по email</option></Select>}</FormField>}
      </fieldset>
      {!options.emailInvitations && <p className={caption}>Почтовый канал не подключён. Можно передать одноразовую ссылку вручную.</p>}
      <Options name="branches" label="Филиалы сотрудника" choices={options.branches} value={[]} disabled={busy} />
      <Button type="submit" variant="primary" loading={busy}>Создать приглашение</Button>
    </form>
    <Notice error={error} status={status} />
    {invitePath && <div className="space-y-2">
      <p className={caption}>Передайте эту одноразовую ссылку лично сотруднику. Он сможет принять её только из аккаунта с подтверждённым указанным email. Сохраните сейчас: повторно ссылку получить нельзя.</p>
      <FormField label="Ссылка для сотрудника">{(id) => <Input id={id} value={typeof window !== "undefined" ? `${window.location.origin}${invitePath}` : invitePath} readOnly onFocus={(e) => e.currentTarget.select()} />}</FormField>
      <Button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(new URL(invitePath, location.origin).href); setStatus("Ссылка скопирована; письмо не отправлялось."); }
        catch { setError("Скопируйте ссылку из поля вручную."); }
      }}>Скопировать ссылку</Button>
    </div>}
  </div>;
}

function InvitationItem({ companyId, item }: { companyId: string; item: OrgInvitation }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const expired = new Date(item.expiresAt) <= new Date();
  const stage = item.acceptedAt ? "Принято" : item.revokedAt ? "Отозвано" : expired ? "Истекло" : "Ожидает подтверждения";
  return <li className={`${panel} flex flex-wrap items-center justify-between gap-2`}>
    <div className="min-w-0"><h3 className="break-all text-sm font-medium">{item.email}</h3><p className={caption}>{roles[item.role]} · {stage}</p><Notice error={error} /></div>
    {!item.revokedAt && !item.acceptedAt && !expired && <Button type="button" disabled={busy} onClick={() => start(async () => {
      setError(""); const r = await revokeOrganizationInvitation(companyId, item.id);
      if (!r.ok) setError(r.error);
    })}>Отозвать приглашение</Button>}
  </li>;
}

function MemberEditor({ companyId, person, options, onClose }: { companyId: string; person: OrgMember; options: OrgOptions; onClose: () => void }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [revoke, showRevoke] = useState(false);
  const [transfer, showTransfer] = useState(false);
  if (person.removedAt) return <p className={caption}>Доступ удалён. При необходимости создайте новое приглашение.</p>;
  if (person.role === "owner") return <p className={caption}>Роль собственника изменяется только отдельной процедурой передачи.</p>;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(""); setStatus("");
    let hours;
    try { hours = hoursData(data); } catch (e) { setError(e instanceof Error ? e.message : "Проверьте график."); return; }
    const role = data.get("role") as MemberRole;
    start(async () => {
      const r = await saveOrganizationMember(companyId, person.id, {
        role, displayName: String(data.get("displayName") || "").trim(), branchIds: data.getAll("branches").map(String), serviceIds: data.getAll("services").map(String), hours,
        transferPhone: String(data.get("transferPhone") || "").trim(),
        permissions: role === "admin" ? { edit_questionnaire: data.has("edit_questionnaire"), integrations: data.has("integrations") } : {},
      });
      if (!r.ok) { setError(r.error); return; }
      setStatus("Данные сотрудника сохранены.");
    });
  }
  function active(next: boolean) {
    setError(""); setStatus("");
    start(async () => {
      const r = await saveOrganizationMember(companyId, person.id, { active: next });
      if (!r.ok) { setError(r.error); return; }
      onClose();
    });
  }
  return <div className="space-y-3 border-t border-line pt-3">
    <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={busy} className={grid}>
        <RoleField value={person.role} />
        <FormField label="Имя сотрудника в компании">{(id) => <Input id={id} name="displayName" defaultValue={person.displayName ?? ""} maxLength={120} />}</FormField>
        <FormField label="Телефон для переадресации">{(id) => <Input id={id} name="transferPhone" type="tel" maxLength={20} defaultValue={person.transferPhone ?? ""} />}</FormField>
      </fieldset>
      <fieldset disabled={busy} className="space-y-2 rounded-md border border-line p-3">
        <legend className="px-1 text-sm font-medium">Дополнительные права администратора</legend>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="edit_questionnaire" defaultChecked={person.permissions?.edit_questionnaire} /> Редактирование базы знаний</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="integrations" defaultChecked={person.permissions?.integrations} /> Управление интеграциями</label>
      </fieldset>
      <div className={grid}>
        <Options name="branches" label="Филиалы сотрудника" choices={options.branches} value={person.branchIds} disabled={busy} />
        <Options name="services" label="Услуги сотрудника" choices={options.services} value={person.serviceIds} disabled={busy} />
      </div>
      <HoursFields value={person.hours} disabled={busy} label="График сотрудника" />
      <Button type="submit" variant="primary" loading={busy}>Сохранить сотрудника</Button>
    </form>
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={busy} onClick={() => active(!!person.disabledAt)}>{person.disabledAt ? "Активировать" : "Деактивировать"}</Button>
      <Button type="button" disabled={busy} onClick={() => showRevoke(!revoke)}>Удалить доступ</Button>
      {!person.disabledAt && <Button type="button" disabled={busy} onClick={() => showTransfer(!transfer)}>Передать права собственника</Button>}
    </div>
    {revoke && <div className="space-y-2 rounded-md border border-line p-3">
      <p className={caption}>Сотрудник потеряет доступ к этой компании. Его личный аккаунт и история компании сохранятся.</p>
      <Button type="button" disabled={busy} onClick={() => start(async () => {
        setError(""); const r = await removeOrganizationMember(companyId, person.id);
        if (!r.ok) { setError(r.error); return; }
        onClose();
      })}>Подтвердить удаление доступа</Button>
    </div>}
    {transfer && <div className="space-y-2 rounded-md border border-line p-3">
      <p className={caption}>Будущий собственник должен подтвердить свой email и настроить 2FA. Передача требует подтверждения текущим собственником по email и свежего входа с 2FA.</p>
      <Button type="button" disabled={busy} onClick={() => start(async () => {
        setError(""); setStatus(""); const r = await startOrganizationTransfer(companyId, person.id);
        if (!r.ok) { setError(r.error); return; }
        if (r.data.pending) setStatus("Запрос создан. Используйте код из письма для подтверждения. Доставка пока не подтверждена.");
      })}>Запросить подтверждение передачи</Button>
    </div>}
    <Notice error={error} status={status} />
  </div>;
}

function MemberItem({ companyId, person, options }: { companyId: string; person: OrgMember; options: OrgOptions }) {
  const [open, setOpen] = useState(false);
  return <li className={`${panel} space-y-3`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h2 className="break-words text-sm font-medium">{person.displayName || person.name || person.email}</h2>
        <p className={`${caption} break-all`}>{person.email} · {roles[person.role]} · {person.removedAt ? "Доступ удалён" : person.disabledAt ? "Доступ отключён" : "Активен"}</p>
      </div>
      {person.role !== "owner" && !person.removedAt && <Button type="button" onClick={() => setOpen(!open)}>{open ? "Свернуть" : "Управлять сотрудником"}</Button>}
    </div>
    {open && <MemberEditor companyId={companyId} person={person} options={options} onClose={() => setOpen(false)} />}
  </li>;
}

function TransferConfirm({ companyId }: { companyId: string }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  return <details className={panel}>
    <summary className="cursor-pointer text-sm font-medium">Подтвердить передачу прав собственника</summary>
    <form className="mt-3 space-y-2" onSubmit={(e) => {
      e.preventDefault(); setError("");
      const token = String(new FormData(e.currentTarget).get("token") || "").trim();
      start(async () => {
        const r = await confirmOrganizationTransfer(companyId, token);
        if (!r.ok) { setError(r.error); return; }
        navigateAfterWorkspaceChange("/app");
      });
    }}>
      <FormField label="Код подтверждения из письма">{(id) => <Input id={id} name="token" type="password" required maxLength={350} autoComplete="off" />}</FormField>
      <Button variant="primary" type="submit" loading={busy}>Подтвердить передачу</Button>
      <Notice error={error} />
    </form>
  </details>;
}

const auditTitles: Record<string, string> = {
  "team.invite": "Создано приглашение",
  "team.invite_revoked": "Приглашение отозвано",
  "team.accept_invite": "Сотрудник принял приглашение",
  "team.role_changed": "Роль сотрудника изменена",
  "team.update": "Изменены данные сотрудника",
  "team.access_removed": "Доступ сотрудника удалён",
  "team.transfer_requested": "Запрошена передача прав собственника",
  "team.ownership_transferred": "Переданы права собственника",
};

function currentMemberName(event: OrgAudit, members: OrgOptions["members"]) {
  if (event.action !== "team.update" && event.action !== "team.role_changed") return;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(event.entity)) return;
  if (event.entityId && event.entityId !== event.entity) return;
  const matches = members.filter(member => member.id === event.entity);
  // Options cover only current members and can fall back to a sign-in email.
  const name = matches.length === 1 ? matches[0]?.name.trim() : undefined;
  return name && !name.includes("@") ? name : undefined;
}

function AuditItem({ event, members }: { event: OrgAudit; members: OrgOptions["members"] }) {
  const t = useTranslations("team");
  const name = currentMemberName(event, members);
  return <li className={panel}>
    <h2 className="text-sm font-medium">{auditTitles[event.action] ?? event.action}</h2>
    {name && <p className="break-all text-sm">{t("currentMemberName", { name })}</p>}
    <p className={caption}>{[event.actorName, event.entity, event.entityId, event.createdAt?.replace("T", " ")].filter(Boolean).join(" · ")}</p>
    {(event.before != null || event.after != null || event.ip) && <details className="mt-2 text-xs">
      <summary className="cursor-pointer">Детали записи</summary>
      {event.ip && <p className={caption}>IP: {event.ip}</p>}
      <dl className="mt-2 space-y-2">
        {event.before != null && <div><dt className={caption}>До</dt><dd><pre className="whitespace-pre-wrap break-all">{JSON.stringify(event.before, null, 2)}</pre></dd></div>}
        {event.after != null && <div><dt className={caption}>После</dt><dd><pre className="whitespace-pre-wrap break-all">{JSON.stringify(event.after, null, 2)}</pre></dd></div>}
      </dl>
    </details>}
  </li>;
}

const views: Record<View, string> = { members: "Сотрудники", invitations: "Приглашения", audit: "История действий" };

export function TeamManager({ companyId, data, options, search, offset }: { companyId: string; data: Data; options: OrgOptions; search: string; offset: number }) {
  return <div className="flex min-h-0 flex-1 flex-col">
    <PageHeader title="Команда" />
    <section className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-4 sm:px-6">
        <nav aria-label="Разделы команды" className="flex flex-wrap gap-2">
          {Object.entries(views).map(([id, name]) => <Link key={id} href={`${path}?view=${id}`} aria-current={data.view === id ? "page" : undefined} className={`rounded-md px-3 py-1.5 text-sm ${data.view === id ? "bg-active text-fg" : "text-fg-muted hover:bg-hover"}`}>{name}</Link>)}
        </nav>
        {data.view === "invitations" && <InviteCreate companyId={companyId} options={options} />}
        {data.view === "members" && <RoleGuide />}
        <SearchBox path={path} group={data.view} search={search} />
        <ul className="space-y-2">
          {data.view === "members" && data.page.results.map((person) => <MemberItem companyId={companyId} key={`${person.id}:${person.role}:${person.disabledAt ?? ""}`} person={person} options={options} />)}
          {data.view === "invitations" && data.page.results.map((item) => <InvitationItem companyId={companyId} key={item.id} item={item} />)}
          {data.view === "audit" && data.page.results.map((event) => <AuditItem key={event.id} event={event} members={options.members} />)}
        </ul>
        {data.page.count === 0 && <p className={caption}>Записей не найдено.</p>}
        <PageLinks path={path} group={data.view} page={data.page} search={search} offset={offset} />
        {data.view === "members" && <TransferConfirm companyId={companyId} />}
      </div>
    </section>
  </div>;
}

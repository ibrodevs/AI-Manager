"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@all/ui";
import { archiveOrganizationBranch, organizationBranchAnalytics, restoreOrganizationBranch, saveOrganizationBranch } from "@/lib/organization-actions";
import type { OrgBranch, OrgOptions, Page } from "@/lib/organization-types";
import { PageLinks, SearchBox } from "./company-manager";
import { caption, FormField, grid, hoursData, HoursFields, Notice, Options, panel } from "./organization-fields";

const path = "/app/settings/branches";
const statLabels: Record<string, string> = {
  bookings: "Записи", appointments: "Записи", leads: "Заявки", calls: "Звонки", members: "Сотрудники",
  services: "Услуги", phoneNumbers: "Номера", appointmentCount: "Записи", leadCount: "Заявки", callCount: "Звонки",
};

function BranchForm({ companyId, branch, options, onClose }: { companyId: string; branch?: OrgBranch; options?: OrgOptions; onClose: () => void }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [archiving, setArchiving] = useState(false);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setStatus("");
    const form = new FormData(e.currentTarget);
    let hours;
    try { hours = hoursData(form); } catch (e) { setError(e instanceof Error ? e.message : "Проверьте график."); return; }
    const read = (key: string) => String(form.get(key) || "").trim();
    start(async () => {
      const r = await saveOrganizationBranch(companyId, branch?.id ?? null, {
        name: read("name"), address: read("address"), landmarks: read("landmarks"), email: read("email"),
        hours, phones: read("phones").split(",").map((p) => p.trim()).filter(Boolean),
        memberIds: form.getAll("members").map(String), serviceIds: form.getAll("services").map(String), phoneNumberIds: form.getAll("numbers").map(String),
      });
      if (!r.ok) { setError(r.error); return; }
      router.refresh();
      if (!branch) { onClose(); return; }
      setStatus("Филиал сохранён.");
    });
  }
  return <div className={`${panel} space-y-3`}>
    <h3 className="font-display text-lg">{branch ? `Редактирование: ${branch.name}` : "Создание филиала"}</h3>
    <form onSubmit={submit} className="space-y-3">
      <fieldset className={grid} disabled={busy}>
        <FormField label="Название филиала">{(id) => <Input id={id} name="name" required maxLength={160} defaultValue={branch?.name} />}</FormField>
        <FormField label="Адрес филиала">{(id) => <Input id={id} name="address" maxLength={500} defaultValue={branch?.address} />}</FormField>
        <FormField label="Ориентиры">{(id) => <Input id={id} name="landmarks" maxLength={500} defaultValue={branch?.landmarks} />}</FormField>
        <FormField label="Email филиала">{(id) => <Input id={id} name="email" type="email" maxLength={254} defaultValue={branch?.email} />}</FormField>
        <FormField label="Контактные телефоны через запятую">{(id) => <Input id={id} name="phones" type="text" maxLength={400} defaultValue={branch?.phones?.join(", ")} />}</FormField>
      </fieldset>
      <HoursFields value={branch?.hours} disabled={busy} label="Рабочий график филиала" />
      <div className={grid}>
        <Options choices={options?.members ?? []} value={branch?.memberIds ?? []} name="members" label="Сотрудники филиала" disabled={busy} />
        <Options choices={options?.services ?? []} value={branch?.serviceIds ?? []} name="services" label="Услуги филиала" disabled={busy} />
        <Options choices={(options?.phoneNumbers ?? []).map((p) => ({ id: p.id, name: p.e164 }))} value={branch?.phoneNumberIds ?? []} name="numbers" label="Номера филиала" disabled={busy} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={busy}>{branch ? "Сохранить филиал" : "Создать филиал"}</Button>
        <Button type="button" onClick={onClose}>Закрыть</Button>
      </div>
    </form>
    {branch && <div className="space-y-2 border-t border-line pt-3">
      <p className={caption}>Архивирование убирает филиал из активного списка и сохраняет прежние записи.</p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={archiving} onChange={(e) => setArchiving(e.target.checked)} /> Подтверждаю архивирование филиала</label>
      <Button type="button" disabled={!archiving || busy} onClick={() => start(async () => {
        const r = await archiveOrganizationBranch(companyId, branch.id);
        if (!r.ok) { setError(r.error); return; }
        router.refresh();
        onClose();
      })}>Архивировать филиал</Button>
    </div>}
    <Notice error={error} status={status} />
  </div>;
}

function BranchCard({ companyId, branch, canManage, options }: { companyId: string; branch: OrgBranch; canManage: boolean; options?: OrgOptions }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [stats, setStats] = useState<Record<string, unknown>>();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return <li className={`${panel} space-y-2`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0"><h3 className="break-words font-medium">{branch.name}</h3>
        {!!branch.address && <p className={caption}>{branch.address}</p>}
        <p className={caption}>{[branch.email, ...(branch.phones ?? [])].filter(Boolean).join(" · ")}</p>
        {branch.archivedAt && <p className={caption}>В архиве</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => {
          if (stats) { setStats(undefined); return; }
          start(async () => {
            setError(""); const r = await organizationBranchAnalytics(companyId, branch.id);
            if (!r.ok) { setError(r.error); return; }
            setStats(r.data);
          });
        }}>{stats ? "Скрыть показатели" : "Показатели филиала"}</Button>
        {canManage && !branch.archivedAt && <Button type="button" onClick={() => setEdit(!edit)}>{edit ? "Свернуть" : "Изменить филиал"}</Button>}
        {canManage && branch.archivedAt && <Button type="button" disabled={busy} onClick={() => start(async () => {
          setError(""); const r = await restoreOrganizationBranch(companyId, branch.id);
          if (!r.ok) setError(r.error);
          else router.refresh();
        })}>Восстановить филиал</Button>}
      </div>
    </div>
    {stats && <dl className="flex flex-wrap gap-3 text-sm" aria-label="Показатели филиала">
      {Object.entries(stats).filter(([key, val]) => typeof val === "number" && key in statLabels).map(([key, val]) => <div key={key}><dt className={caption}>{statLabels[key]}</dt><dd>{String(val)}</dd></div>)}
      {!Object.entries(stats).some(([key, val]) => typeof val === "number" && key in statLabels) && <div className={caption}>Сервер не вернул доступных показателей.</div>}
    </dl>}
    <Notice error={error} />
    {edit && <BranchForm companyId={companyId} key={JSON.stringify(branch)} branch={branch} options={options} onClose={() => setEdit(false)} />}
  </li>;
}

export function BranchesManager({ companyId, page, options, canManage, search, offset }: { companyId: string; page: Page<OrgBranch>; options?: OrgOptions; canManage: boolean; search: string; offset: number }) {
  const [create, setCreate] = useState(false);
  return <section className="space-y-3">
    <h2 className="font-display text-lg">Филиалы компании</h2>
    <SearchBox path={path} search={search}>{canManage && <Button type="button" variant="primary" onClick={() => setCreate(!create)}>{create ? "Скрыть форму" : "Новый филиал"}</Button>}</SearchBox>
    {create && <BranchForm companyId={companyId} options={options} onClose={() => setCreate(false)} />}
    <ul className="space-y-2">{page.results.map((branch) => <BranchCard companyId={companyId} key={branch.id} branch={branch} options={options} canManage={canManage} />)}</ul>
    {page.results.length === 0 && <p className={caption}>Филиалы не найдены.</p>}
    <PageLinks path={path} page={page} search={search} offset={offset} />
  </section>;
}

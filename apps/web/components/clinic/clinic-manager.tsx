"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, PageHeader, Select, Textarea } from "@all/ui";
import { clinicIssueTickets, clinicJoinWait, clinicPatientSearch, clinicSaveDirectory, clinicWriteTicket, clinicWriteWait } from "@/lib/clinic-actions";
import { calendarClock } from "@/lib/calendar-clock";
import type { ClinicDirectoryKind, ClinicDoctor, ClinicOption, ClinicPatient, ClinicPolicy, ClinicRoom, ClinicDistrict, ClinicTicket, ClinicTicketAction, ClinicView } from "@/lib/clinic-types";
import { caption, FormField, grid, HoursFields, hoursData, Notice, panel } from "@/components/organization/organization-fields";

const title: Record<ClinicDirectoryKind, string> = { specialties: "Специальности", rooms: "Кабинеты", districts: "Участки", doctors: "Врачи", policies: "Правила записи" };
const singular: Record<ClinicDirectoryKind, string> = { specialties: "специальность", rooms: "кабинет", districts: "участок", doctors: "врача", policies: "правила записи" };
const states: Record<string, string> = { scheduled: "Запланирован", open: "Свободен", offered: "Предложен из очереди", reserved: "Забронирован", confirmed: "Подтверждён", withdrawn: "Снят с выдачи", completed: "Посещение завершено", no_show: "Неявка", waiting: "Ожидает", expired: "Предложение истекло", accepted: "Подтверждено", declined: "Отказ", removed: "Удалён из очереди" };
const events: Record<string, string> = {
  "ticket.issued": "Выпуск талона", "ticket.opened": "Открытие записи", "ticket.reserve": "Ручное бронирование", "ticket.confirm": "Подтверждение",
  "ticket.release": "Талон освобождён", "ticket.move": "Перенос записи", "ticket.moved_in": "Запись перенесена на этот талон", "ticket.withdraw": "Талон снят с выдачи",
  "ticket.complete": "Посещение завершено", "ticket.no-show": "Отмечена неявка", "ticket.withdrawn": "Талон больше недоступен", "ticket.reserve_expired": "Ручное бронирование не подтвердили вовремя",
  "waitlist.join": "Добавление с согласием", "waitlist.offer": "Создано предложение", "waitlist.accepted": "Пациент подтвердил", "waitlist.declined": "Пациент отказался",
  "waitlist.expired": "Предложение истекло", "waitlist.requeued": "Возвращён в очередь: ресурс недоступен", "waitlist.removed": "Пациент вышел из очереди",
};

type MutateResult = { ok: boolean; error?: string };
function useMutation() {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const router = useRouter();
  const run = (operation: () => Promise<MutateResult>, message: string, done?: () => void) => {
    setError(""); setStatus("");
    start(async () => {
      try {
        const response = await operation();
        if (!response.ok) { setError(response.error || "Действие не выполнено."); return; }
        setStatus(message);
        done?.();
        router.refresh();
      } catch (e) { setError(e instanceof Error ? e.message : "Действие не выполнено."); }
    });
  };
  return { busy, run, notice: <Notice error={error} status={status} /> };
}

function str(data: FormData, name: string) { return String(data.get(name) || "").trim(); }
function time(value: string, tz: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error("Укажите дату и время.");
  const wall = Date.parse(value + ":00Z");
  const clock = calendarClock(tz);
  const utc = clock.fromLocal(wall);
  if (!Number.isFinite(utc) || clock.localDate(utc).toISOString().slice(0, 16) !== value) throw new Error("Это время недоступно в часовом поясе компании.");
  // At a DST fallback this wall time may refer to two different instants.
  if ([-7_200_000, -3_600_000, -1_800_000, 1_800_000, 3_600_000, 7_200_000].some((delta) => clock.localDate(utc + delta).getTime() === wall)) {
    throw new Error("Время неоднозначно из-за перевода часов. Выберите другое.");
  }
  return new Date(utc).toISOString();
}
function LocalTime({ value, tz }: { value: string; tz: string }) {
  return <time dateTime={value}>{new Intl.DateTimeFormat("ru", {timeZone: tz, dateStyle: "short", timeStyle: "short"}).format(new Date(value))}</time>;
}
function Picker({ label, name, items, value, required = true }: { label: string; name: string; items: ClinicOption[]; value?: string; required?: boolean }) {
  return <FormField label={label}>{(id) => <Select id={id} name={name} defaultValue={value ?? ""} required={required}>
    <option value="">{required ? "Выберите запись" : "Не выбрано"}</option>
    {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </Select>}</FormField>;
}
function Check({ name, children, value }: { name: string; children: ReactNode; value?: boolean }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={value} />{children}</label>;
}
type DirItem = ClinicOption | ClinicRoom | ClinicDistrict | ClinicDoctor | ClinicPolicy;
function DirectoryForm({ view, company, kind, item }: { view: ClinicView; company: string; kind: ClinicDirectoryKind; item?: DirItem }) {
  const { busy, run, notice } = useMutation();
  const doctor = kind === "doctors" ? item as ClinicDoctor | undefined : undefined;
  const location = kind === "rooms" || kind === "districts" ? item as ClinicDistrict | undefined : undefined;
  const policy = kind === "policies" ? item as ClinicPolicy | undefined : undefined;
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    run(() => {
      const payload: Record<string, unknown> = {};
      if (kind !== "policies") payload.name = str(data, "name");
      if (["rooms", "districts", "policies"].includes(kind)) payload.branchId = str(data, "branch");
      if (kind === "districts") payload.coverage = str(data, "coverage");
      if (kind === "doctors") Object.assign(payload, { specialtyId: str(data,"specialty"), roomId: str(data, "room"), districtId: str(data, "district") || null, staffId: str(data, "staff") || null,
        hours: hoursData(data), active: data.has("active") });
      if (kind === "policies") Object.assign(payload, { attachmentRequired: data.has("attachment"), bookingNoticeMinutes: Number(str(data, "notice")), confirmMinutes: Number(str(data, "confirm")) });
      return clinicSaveDirectory(company, kind, item?.id ?? null, payload);
    }, "Сохранено.");
  };
  return <form onSubmit={onSubmit} className="space-y-3">
    <fieldset className={grid} disabled={busy}>
      {kind !== "policies" && <FormField label={{specialties:"Название специальности",rooms:"Название кабинета",districts:"Название участка",doctors:"Имя врача"}[kind]}>{(id) => <Input id={id} name="name" required maxLength={100} defaultValue={item && "name" in item ? item.name : ""} />}</FormField>}
      {["rooms","districts","policies"].includes(kind) && <Picker label="Филиал" name="branch" items={view.branches} value={location?.branchId ?? policy?.branchId} />}
      {kind === "districts" && <FormField label="Зона прикрепления (без адресов пациентов)">{(id) => <Input id={id} name="coverage" maxLength={240} defaultValue={location?.coverage ?? ""} />}</FormField>}
      {kind === "doctors" && <>
        <Picker label="Специальность врача" name="specialty" items={view.specialties} value={doctor?.specialtyId} />
        <Picker label="Кабинет врача" name="room" items={view.rooms} value={doctor?.roomId} />
        <Picker label="Специалист из общего календаря" name="staff" items={view.staff ?? []} value={doctor?.staffId ?? undefined} required={false} />
        <Picker label="Участок врача" name="district" items={view.districts} value={doctor?.districtId ?? undefined} required={false} />
        <Check name="active" value={doctor?.active ?? true}>Доступен для выпуска талонов</Check>
      </>}
      {kind === "policies" && <>
        <Check name="attachment" value={policy?.attachmentRequired}>Требовать проверку прикрепления регистратором</Check>
        <FormField label="Минимум минут до записи">{(id) => <Input id={id} name="notice" type="number" min={0} max={1440} defaultValue={policy?.bookingNoticeMinutes ?? 0} required />}</FormField>
        <FormField label="Минут для подтверждения предложения">{(id) => <Input id={id} name="confirm" type="number" min={5} max={30} defaultValue={policy?.confirmMinutes ?? 15} required />}</FormField>
      </>}
    </fieldset>
    {kind === "doctors" && <HoursFields value={doctor?.hours} disabled={busy} label="Рабочий график врача" />}
    <Button type="submit" loading={busy} variant="primary">{item ? "Сохранить изменения" : `Добавить ${singular[kind]}`}</Button>
    {notice}
  </form>;
}
function DirectoryPane({ view, company }: { view: ClinicView; company: string }) {
  const [kind, setKind] = useState<ClinicDirectoryKind>("specialties");
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">{Object.entries(title).map(([key, value]) => <Button key={key} type="button" aria-pressed={kind === key} variant={kind === key ? "primary" : "secondary"} onClick={() => setKind(key as ClinicDirectoryKind)}>{value}</Button>)}</div>
    <section className={`${panel} space-y-3`} aria-label={title[kind]}>
      <h2 className="font-display text-lg">{title[kind]}</h2>
      <DirectoryForm key={kind} view={view} company={company} kind={kind} />
      <ul className="space-y-2">{view[kind].map((item) => <li key={item.id} className="border-t border-line pt-2">
        <details><summary className="cursor-pointer text-sm font-medium">{("name" in item ? item.name : view.branches.find((b) => b.id === item.branchId)?.name) || "Филиал"} · Изменить</summary>
          <div className="mt-2"><DirectoryForm view={view} company={company} kind={kind} item={item} /></div>
        </details>
      </li>)}</ul>
    </section>
  </div>;
}

function PatientPicker({ company, onChange }: { company: string; onChange: (id: string) => void }) {
  const [term, setTerm] = useState("");
  const [options, setOptions] = useState<ClinicPatient[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, start] = useTransition();
  const [message, setMessage] = useState("");
  return <div className="rounded-md border border-line p-2">
    <div className="flex flex-wrap items-end gap-2">
      <FormField label="Найти пациента в контактах">{(id) => <Input id={id} value={term} onChange={(e) => setTerm(e.target.value)} maxLength={100} />}</FormField>
      <Button type="button" disabled={term.trim().length < 2} loading={busy} onClick={() => start(async () => {
        setMessage(""); setSelected(""); onChange("");
        const result = await clinicPatientSearch(company, term);
        if (!result.ok) { setMessage(result.error); return; }
        setOptions(result.data.results);
        if (!result.data.results.length) setMessage("Подходящих контактов нет.");
      })}>Найти пациента</Button>
      <Link href="/app/contacts" className="text-xs underline">Открыть контакты</Link>
    </div>
    {options.length > 0 && <FormField label="Пациент">{(id) => <Select id={id} value={selected} onChange={(e) => { setSelected(e.target.value); onChange(e.target.value); }} required>
      <option value="">Выберите пациента</option>
      {options.map((item) => <option key={item.id} value={item.id}>{item.name || "Без имени"}{item.phoneEnding && ` · …${item.phoneEnding}`}</option>)}
    </Select>}</FormField>}
    {message && <p className={caption} role="status">{message}</p>}
  </div>;
}
function IssuePane({ company, view }: { company: string; view: ClinicView }) {
  const { busy, run, notice } = useMutation();
  const [scheduled, setScheduled] = useState(false);
  return <form aria-label="Выпуск талонов" className={`${panel} space-y-3`} onSubmit={(e) => {
    e.preventDefault(); const data = new FormData(e.currentTarget);
    run(() => clinicIssueTickets(company, {
      doctorId: str(data, "doctor"), startsAt: str(data, "slots").split(/[\n,]+/).filter(Boolean).map((slot) => time(slot.trim(), view.timezone)),
      opensAt: scheduled ? time(str(data, "opens"), view.timezone) : new Date().toISOString(),
      durationMinutes: Number(str(data, "duration")),
    }), "Партия талонов сохранена.");
  }}>
    <h2 className="font-display text-lg">Выпуск талонов</h2>
    <fieldset className={grid} disabled={busy}>
      <Picker label="Врач для талонов" name="doctor" items={view.doctors.filter((d) => d.active)} />
      <FormField label="Длительность талона, минуты">{(id) => <Input id={id} name="duration" type="number" min={5} max={120} defaultValue={20} required />}</FormField>
      <FormField label="Время приёма (по одному на строку)">{(id) => <Textarea id={id} name="slots" placeholder="2026-12-31T10:00" maxLength={1050} required />}</FormField>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={scheduled} onChange={(e) => setScheduled(e.target.checked)} /> Открыть партию позже</label>
      {scheduled && <FormField label="Время открытия партии">{(id) => <Input id={id} name="opens" type="datetime-local" required />}</FormField>}
    </fieldset>
    <p className={caption}>До 50 талонов. Время врача и кабинета резервируется в общем календаре. Часовой пояс: {view.timezone}.</p>
    <Button type="submit" variant="primary" loading={busy} disabled={!view.doctors.some((d) => d.active)}>Выпустить талоны</Button>
    {notice}
  </form>;
}
const ticketActions: Record<ClinicTicketAction, string> = {
  reserve: "Забронировать", confirm: "Подтвердить запись", release: "Освободить талон", move: "Перенести запись", withdraw: "Снять с выдачи", complete: "Завершить посещение", "no-show": "Отметить неявку",
};
function TicketCard({ company, view, row }: { company: string; view: ClinicView; row: ClinicTicket }) {
  const { busy, run, notice } = useMutation();
  const [editor, setEditor] = useState<ClinicTicketAction>();
  const [contact, setContact] = useState("");
  const possible: ClinicTicketAction[] = row.state === "open" ? ["reserve", "withdraw"]
    : row.state === "reserved" ? ["confirm", "release", "move"] : row.state === "confirmed" ? ["release", "move", "complete", "no-show"]
    : row.state === "scheduled" || row.state === "offered" ? ["withdraw"] : [];
  return <li className={`${panel} space-y-2`}>
    <h3 className="text-sm font-medium">{row.doctorName} · <LocalTime value={row.startsAt} tz={view.timezone} /></h3>
    <p className={caption}>{row.specialtyName} · {row.room} · {states[row.state] ?? row.state}</p>
    {row.state === "scheduled" && <p className={caption}>Откроется <LocalTime value={row.opensAt} tz={view.timezone} /></p>}
    {row.patientName && <p className="text-sm">Пациент: {row.patientName}</p>}
    <div className="flex flex-wrap gap-2">
      {possible.map((action) => <Button key={action} type="button" disabled={busy} onClick={() => setEditor(editor === action ? undefined : action)}>{ticketActions[action]}</Button>)}
    </div>
    {editor && possible.includes(editor) && <form className="space-y-2 rounded-md border border-line p-2" onSubmit={(e) => {
      e.preventDefault(); const d = new FormData(e.currentTarget);
      const data = editor === "reserve" ? { contactId: contact, attachmentChecked: d.has("attachment") } : editor === "move" ? { ticketId: str(d,"ticket") } : {};
      run(() => clinicWriteTicket(company, row.id, editor, data), "Талон обновлён.", () => setEditor(undefined));
    }}>
      {editor === "reserve" && <><PatientPicker company={company} onChange={setContact} /><Check name="attachment">Прикрепление проверено</Check></>}
      {editor === "move" && <Picker label="Новый талон того же врача" name="ticket" items={view.tickets.filter((x) => x.id !== row.id && x.doctorId === row.doctorId && x.state === "open").map((x) => ({id:x.id, name: new Intl.DateTimeFormat("ru", {timeZone:view.timezone,dateStyle:"short",timeStyle:"short"}).format(new Date(x.startsAt))}))} />}
      <Button type="submit" variant="primary" loading={busy} disabled={editor === "reserve" && !contact}>Выполнить: {ticketActions[editor].toLowerCase()}</Button>
    </form>}
    {notice}
  </li>;
}
function WaitPane({ company, view }: { company: string; view: ClinicView }) {
  const { busy, run, notice } = useMutation();
  const [contact, setContact] = useState("");
  const [doctorMode, setDoctorMode] = useState(false);
  return <section className="space-y-3">
    <form className={`${panel} space-y-3`} onSubmit={(e) => {
      e.preventDefault(); const d = new FormData(e.currentTarget);
      run(() => clinicJoinWait(company, {
        contactId: contact, doctorId: doctorMode ? str(d, "doctor") : null, specialtyId: doctorMode ? null : str(d, "specialty"),
        districtId: str(d, "district") || null, startsAt: time(str(d, "start"), view.timezone), endsAt: time(str(d, "end"), view.timezone),
        consent: d.has("consent"), contactPreference: str(d, "preference"), priority: d.has("priority") ? 1 : 0, attachmentChecked: d.has("attachment"),
      }), "Согласие записано, пациент в очереди.");
    }}>
      <h2 className="font-display text-lg">Добавление в очередь</h2>
      <PatientPicker company={company} onChange={setContact} />
      <fieldset className={grid} disabled={busy}>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={doctorMode} onChange={(e) => setDoctorMode(e.target.checked)} /> Запись только к конкретному врачу</label>
        {doctorMode ? <Picker key="doctor" label="Врач ожидания" name="doctor" items={view.doctors.filter((d) => d.active)} /> : <Picker key="specialty" label="Специальность ожидания" name="specialty" items={view.specialties} />}
        <Picker label="Участок ожидания" name="district" items={view.districts} required={false} />
        <FormField label="Начало периода ожидания">{(id) => <Input id={id} name="start" type="datetime-local" required />}</FormField>
        <FormField label="Конец периода ожидания">{(id) => <Input id={id} name="end" type="datetime-local" required />}</FormField>
        <Picker label="Предпочитаемый способ связи" name="preference" items={[{ id:"sms",name:"SMS" },{id:"callback",name:"Звонок регистратора"}]} value="callback" />
        <Check name="attachment">Прикрепление проверено</Check>
        <Check name="priority">Организационный приоритет (не медицинская оценка)</Check>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consent" required /> Пациент явно согласился на лист ожидания и связь по этому запросу</label>
      </fieldset>
      <p className={caption}>Не указывайте диагнозы, жалобы и иные медицинские данные. Предложения сохраняются внутри кабинета. Автоматическая внешняя доставка не подключена.</p>
      <Button type="submit" variant="primary" disabled={!contact} loading={busy}>Добавить в лист ожидания</Button>
      {notice}
    </form>
    <ul aria-label="Лист ожидания" className="space-y-2">{view.waiting.map((row) => <li key={row.id} className={`${panel} space-y-2`}>
      <h3 className="text-sm font-medium">{row.name || "Контакт удалён"}</h3>
      <p className={caption}>{states[row.state] ?? row.state}{row.position !== null && row.position > 0 ? ` · Место в выбранной очереди: ${row.position}` : ""}
        {row.doctorId ? ` · ${view.doctors.find((d) => d.id === row.doctorId)?.name ?? "Врач"}` : ` · ${view.specialties.find((d) => d.id === row.specialtyId)?.name ?? "Специальность"}`}</p>
      {row.expiresAt && row.state === "offered" && <p className={caption}>Ответ до <LocalTime value={row.expiresAt} tz={view.timezone} />. Внешняя доставка не подтверждена.</p>}
      {row.state === "offered" && <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => run(() => clinicWriteWait(company, row.id, "accept"), "Запись подтверждена.")}>Принять подтверждение пациента</Button>
        <Button type="button" disabled={busy} onClick={() => run(() => clinicWriteWait(company, row.id, "decline"), "Отказ сохранён.")}>Зафиксировать отказ</Button>
      </div>}
      {(row.state === "waiting" || row.state === "offered") && <Button type="button" disabled={busy} onClick={() => run(() => clinicWriteWait(company, row.id, "remove"), "Пациент снят с очереди.")}>Удалить из очереди</Button>}
    </li>)}</ul>
  </section>;
}
function History({ view }: { view: ClinicView }) {
  return <section className="space-y-3">
    <h2 className="font-display text-lg">История талонов и очереди</h2>
    {!!(view.legacyTickets || view.legacyWaits) && <details className={panel}>
      <summary className="cursor-pointer text-sm">Старые записи (только чтение): {view.legacyTickets} талонов и {view.legacyWaits} ожиданий</summary>
      <p className={caption}>Не участвуют в автоматической выдаче. Для переноса безопасно подтвердите данные и новый график; для очереди заново запросите согласие.</p>
      <ul className="space-y-1 text-xs">{view.legacyTicketRows?.map((row) => <li key={row.id}>{row.doctor} · {row.specialty} · <LocalTime value={row.startsAt} tz={view.timezone} /> · {row.status}</li>)}</ul>
      <ul className="space-y-1 text-xs">{view.legacyWaitRows?.map((row) => <li key={row.id}>{row.scope} · #{row.position} · {row.status}</li>)}</ul>
    </details>}
    <ul className="space-y-2">{view.events.map((row) => <li key={row.id} className={panel}>
      <h3 className="text-sm font-medium">{events[row.kind] ?? row.kind}</h3>
      <p className={caption}><LocalTime value={row.at} tz={view.timezone} />{row.delivery === "recorded_no_provider" && " · Зафиксировано внутри кабинета; сообщение не отправлено."}</p>
    </li>)}</ul>
  </section>;
}
const panes = { tickets: "Талоны", waiting: "Лист ожидания", directory: "Справочники", history: "История" } as const;
type Pane = keyof typeof panes;

export function ClinicManager({ view, company }: { view: ClinicView; company: string }) {
  const [tab, setTab] = useState<Pane>("tickets");
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  useEffect(() => {
    const id = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 30_000);
    return () => window.clearInterval(id);
  }, [refresh]);
  return <div className="flex min-h-0 flex-1 flex-col">
    <PageHeader title="Поликлиника"><Link href="/app/calendar" className="text-xs underline">Календарь</Link></PageHeader>
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <div className="mx-auto max-w-5xl space-y-4">
        <nav aria-label="Разделы поликлиники" className="flex flex-wrap gap-2">
          {Object.entries(panes).map(([id, label]) => <Button type="button" key={id} aria-pressed={id === tab} variant={id === tab ? "primary" : "secondary"} onClick={() => setTab(id as Pane)}>{label}</Button>)}
          <Button type="button" onClick={refresh}>Обновить</Button>
        </nav>
        {tab === "tickets" && <><IssuePane company={company} view={view} />{!view.tickets.length && <p className={caption}>Талонов нет. Настройте врача и рабочий график в справочниках.</p>}<ul aria-label="Талоны поликлиники" className="space-y-2">{view.tickets.map((row) => <TicketCard key={row.id} company={company} view={view} row={row} />)}</ul></>}
        {tab === "waiting" && <WaitPane company={company} view={view} />}
        {tab === "directory" && <DirectoryPane company={company} view={view} />}
        {tab === "history" && <History view={view} />}
      </div>
    </div>
  </div>;
}

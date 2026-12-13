"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { changedDraft, checkedStart, readSchedule, reviewedBooking, type ScheduleRead } from "@/lib/schedule-read";
import { Button, Input, Pill } from "@all/ui";
import { useRouter } from "next/navigation";
import { calendarBookingHistory, calendarContacts, calendarExceptions, calendarOptions, calendarSchedule,
  createBusinessCalendarResource, putCalendarException, removeCalendarException, saveCalendarBooking, saveCalendarRules, setCalendarBookingStatus } from "@/lib/business-calendar-actions";
import type { Booking, BookingState, CalendarException, CalendarOptions, History, Pair, Rule, Window } from "@/lib/business-calendar-types";

const label: Record<BookingState, string> = {
  held: "Ожидает подтверждения", booked: "Подтверждена", cancelled: "Отменена", done: "Выполнена", no_show: "Неявка", blocked: "Недоступно",
};
const days: [string,string][] = [["mon","Пн"],["tue","Вт"],["wed","Ср"],["thu","Чт"],["fri","Пт"],["sat","Сб"],["sun","Вс"]];
const localDay = (tz: string) => {
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts();
  const p = Object.fromEntries(year.map((x) => [x.type,x.value]));
  return p.year + "-" + p.month + "-" + p.day;
};
const cls = "w-full rounded-md border border-line bg-input px-2 py-1.5 text-sm";
type Props = { timezone: string; canWrite: boolean; canManage: boolean; };
export function ScheduleBooking({ timezone, canWrite, canManage }: Props) {
  const router = useRouter();
  const t = useTranslations();
  const [option, setOption] = useState<CalendarOptions>();
  const [resource, setResource] = useState("");
  const [service, setService] = useState("");
  const [branch, setBranch] = useState("");
  const [day, setDay] = useState(() => localDay(timezone));
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [read, setRead] = useState<ScheduleRead>();
  const [contactText, setContactText] = useState("");
  const [contacts, setContacts] = useState<Pair[]>([]);
  const [contact, setContact] = useState("");
  const [start, setStart] = useState<string | null>("");
  const [note, setNote] = useState("");
  const [edit, setEdit] = useState<Booking>();
  const [history, setHistory] = useState<History[]>([]);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setMessage] = useState("");
  const query = useMemo(() => open && day ? { resource, service, day, branch, version, retry } : null,
    [open, resource, service, day, branch, version, retry]);
  // Old rows disappear synchronously, before the new request starts.
  const current = read?.query === query ? read : undefined;
  const view = current?.slots;
  const bookings = current?.bookings ?? [];
  const changed = changedDraft(edit, bookings);
  const canSubmit = !busy && !!current?.bookings && !changed && start !== null &&
    (!start || !!view) && (!!edit || (!!contact && !!start));
  const fmt = new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const offsetLabel = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, timeZoneName: "shortOffset" });
  const duplicateTimes = new Set(view?.slots.map((slot) => fmt.format(new Date(slot.startsAt)))
    .filter((text, i, labels) => labels.indexOf(text) !== i) ?? []);
  const zoneStamp = (instant: Date) => offsetLabel.formatToParts(instant).find((part) => part.type === "timeZoneName")?.value;
  const eligible = (option?.resources ?? []).filter((x) => (!branch || x.branchId === branch) && !x.kind.startsWith("clinic_"));
  useEffect(() => { void calendarOptions().then((x) => x.ok ? setOption(x.data) : setError(x.error)); }, [version]);
  useEffect(() => {
    let active = true;
    if (canWrite) void calendarContacts(contactText).then((x) => { if (active && x.ok) setContacts(x.data); });
    return () => { active = false; };
  }, [contactText, canWrite]);
  useEffect(() => readSchedule(query, (result) => {
    setRead(result);
    const fresh = result.slots;
    if (fresh) setStart(previous => checkedStart(previous, fresh));
  }), [query]);

  function resetChoice() { setStart(""); setError(""); }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || start === null) return;
    setBusy(true); setError("");
    const result = await saveCalendarBooking(edit?.id ?? null, edit
      ? { ...(start ? { startsAt: start, resourceId: resource, serviceId: service } : {}), note }
      : { resourceId: resource, serviceId: service, startsAt: start, contactId: contact, note });
    setBusy(false);
    if (!result.ok) { setError(result.error); setVersion((x) => x + 1); return; }
    setMessage(edit ? "Изменения сохранены." : "Запись создана. Уведомление в кабинете; клиенту сообщение не отправлено.");
    setStart(""); setEdit(undefined); setNote(""); setVersion((x) => x + 1); router.refresh();
  }
  async function setState(booking: Booking, next: BookingState) {
    if (busy || !bookings.includes(booking)) return;
    setBusy(true); setError(""); setMessage("");
    const result = await setCalendarBookingStatus(booking.id, next, reviewedBooking(booking));
    setBusy(false);
    if (!result.ok) {
      if (result.httpStatus === 409 && result.code === "booking_changed") {
        // Read the current list, never repeat the status decision.
        setError(t("calendar.reviewChanged"));
        setHistory([]);
        setRetry(n => n + 1);
      } else setError(result.error);
      return;
    }
    setMessage(label[result.data.status]); setVersion((x) => x+1); router.refresh();
  }
  function editBooking(row: Booking) {
    setEdit(row); setNote(row.note || ""); setResource(row.resourceId); setService(row.serviceId ?? ""); resetChoice();
    setMessage("Для переноса выберите другой свободный слот.");
  }
  return <details className="mx-3 mt-2 max-h-[55%] shrink-0 overflow-auto" onToggle={event => {
    if (event.target !== event.currentTarget) return;
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) { setHistory([]); setMessage(""); }
  }}>
    <summary className="cursor-pointer py-2 text-sm font-medium">Расписание и запись клиента</summary>
    <section className="grid gap-4 rounded-xl border border-line bg-subtle p-4" aria-label="Слоты и запись клиента">
    <div><h2 className="text-base font-semibold">Свободные слоты и запись</h2><p className="text-xs text-fg-muted">Часовой пояс: {timezone}. Свободные слоты считает сервер по расписанию, исключениям и длительности услуги.</p></div>
    <div className="grid gap-2 md:grid-cols-4">
      <label className="text-xs">Дата записи<Input type="date" value={day} onChange={(e)=>{setDay(e.target.value);resetChoice();}} /></label>
      <label className="text-xs">Филиал записи<select className={cls} value={branch} onChange={(e)=>{setBranch(e.target.value);setResource("");resetChoice();}}><option value="">Все филиалы</option>{option?.branches.map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="text-xs">Ресурс записи<select className={cls} value={resource} onChange={(e)=>{setResource(e.target.value);resetChoice();}}><option value="">Выберите ресурс</option>{eligible.map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="text-xs">Услуга записи<select className={cls} value={service} onChange={(e)=>{setService(e.target.value);resetChoice();}}><option value="">Выберите услугу</option>{option?.services.map((x)=><option key={x.id} value={x.id}>{x.name} · {x.durationMin} мин</option>)}</select></label>
    </div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {status && <p role="status" className="text-sm text-fg-muted">{status}</p>}
    {query && !current && <p className="text-sm" aria-live="polite">{t("common.loading")}</p>}
    {current?.error !== undefined && <p className="text-sm text-danger" role="alert">
      {current.error || t("common.errorTitle")} <Button type="button" size="sm" onClick={() => setRetry(n => n + 1)}>{t("common.retry")}</Button>
    </p>}
    {start === null && <p className="text-sm text-danger" role="alert">{t("calendar.reselectTime")}</p>}
    {changed && <p className="text-sm text-danger" role="alert">{t("calendar.changedDraft")}</p>}
    {view && (!view.configured ? <p>График не настроен. Слоты не выдаются.</p> : view.slots.length ?
      <div className="flex flex-wrap gap-2" aria-label="Время записи">
        {view.slots.map((s)=><button key={s.startsAt} type="button" data-slot={s.available ? "free" : "busy"} disabled={!canWrite || !s.available || busy}
          aria-pressed={start === s.startsAt} onClick={()=>setStart(s.startsAt)} className={cls + " !w-auto " + (start === s.startsAt ? "bg-success-bg" : "")}>
          {fmt.format(new Date(s.startsAt))}–{fmt.format(new Date(s.endsAt))}
          {duplicateTimes.has(fmt.format(new Date(s.startsAt))) ? " · " + zoneStamp(new Date(s.startsAt)) : ""}
          {s.available ? "" : " · занято"}
        </button>)}
      </div> : <p>На этот день нет рабочих окон для этой услуги.</p>)}
    {canWrite && <form onSubmit={submit} className="grid gap-2 md:grid-cols-3">
      {!edit && <label className="text-xs">Поиск клиента<Input value={contactText} onChange={(e)=>setContactText(e.target.value)} /></label>}
      {!edit && <label className="text-xs">Клиент записи<select className={cls} value={contact} onChange={(e)=>setContact(e.target.value)}><option value="">Выберите контакт CRM</option>{contacts.map((x)=><option key={x.id} value={x.id}>{x.name || "Без имени"}</option>)}</select></label>}
      <label className="text-xs">Заметка к записи<Input maxLength={500} value={note} onChange={(e)=>setNote(e.target.value)} /></label>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={!canSubmit}>{edit ? "Сохранить изменения записи" : "Создать запись клиента"}</Button>
        {edit && <Button type="button" onClick={()=>{setEdit(undefined);setNote("");resetChoice();}}>Не изменять</Button>}
      </div>
    </form>}
    <div className="grid gap-2">
      <h3 className="text-sm font-medium">Записи за день</h3>
      {current?.bookings && !bookings.length && <p className="text-sm text-fg-muted">Нет записей по этим фильтрам.</p>}
      {bookings.map((row)=><div key={row.id} data-booking={row.id} className="flex flex-wrap items-center gap-2 rounded border border-line p-2 text-sm">
        <span>{fmt.format(new Date(row.startsAt))} · {row.contactName || "Без контакта"}</span><Pill tone="neutral">{label[row.status]}</Pill>
        {canWrite && ["held","booked"].includes(row.status) && !option?.resources.find((x)=>x.id===row.resourceId)?.kind.startsWith("clinic_") && <>
          {row.status === "held" && <Button size="sm" disabled={busy} onClick={()=>void setState(row,"booked")}>Подтвердить запись</Button>}
          <Button size="sm" disabled={busy} onClick={()=>editBooking(row)}>Перенести или изменить</Button>
          <Button size="sm" disabled={busy} onClick={()=>void setState(row,"cancelled")}>Отменить запись</Button>
        </>}
        <Button size="sm" onClick={()=>void calendarBookingHistory(row.id).then((x)=>x.ok?setHistory(x.data.history):setError(x.error))}>История записи</Button>
      </div>)}
      {!!history.length && <ol aria-label="История изменений" className="grid gap-1 text-sm">{history.map((x,i)=><li key={x.at+i}>{fmt.format(new Date(x.at))} · {x.action.replace("calendar.","")}</li>)}</ol>}
    </div>
    {canManage && option && <ManageSchedule option={option} day={day} onChange={()=>{setVersion(x=>x+1);setMessage("Расписание сохранено.");}} onError={setError} />}
  </section></details>;
}

function ManageSchedule({option, day, onChange, onError}: {option: CalendarOptions; day: string; onChange(): void; onError(s: string): void}) {
  const [kind,setKind] = useState<"branches"|"staff">("branches");
  const [id,setId] = useState("");
  const [weekly,setWeekly] = useState<Record<string, Window[]>>({});
  const [scope,setScope] = useState<"branchId"|"resourceId">("branchId");
  const [exId,setExId] = useState("");
  const [from,setFrom] = useState("08:00");
  const [to,setTo] = useState("18:00");
  const [closed,setClosed] = useState(true);
  const [list,setList] = useState<CalendarException[]>([]);
  const [rule,setRule] = useState<Rule>(option.policy);
  const [exLabel,setExLabel] = useState("");
  const [resourceName,setResourceName] = useState("");
  const [resourceKind,setResourceKind] = useState("staff");
  const [resourceBranch,setResourceBranch] = useState("");
  const [resourceStaff,setResourceStaff] = useState("");
  const people = option.staff;
  useEffect(() => {
    let alive = true;
    if (id) void calendarSchedule(kind,id).then((r)=>{if (alive && r.ok) setWeekly(r.data.hours);});
    return ()=>{alive=false;};
  }, [id,kind]);
  function refresh() { if (day) void calendarExceptions(day).then((r)=>{if(r.ok)setList(r.data.exceptions);}); }
  const patchWindow = (dayCode:string,index:number,k:"start"|"end",value:string) => setWeekly((v)=>({...v,[dayCode]:(v[dayCode]??[]).map((w,i)=>i===index?{...w,[k]:value}:w)}));
  return <details className="rounded border border-line p-3">
    <summary className="cursor-pointer font-medium" onClick={refresh}>Рабочие графики, исключения и правила</summary>
    <div className="mt-3 grid gap-3">
      <div className="grid gap-2 md:grid-cols-5">
        <label className="text-xs">Название ресурса<Input value={resourceName} maxLength={100} onChange={(e)=>setResourceName(e.target.value)} /></label>
        <label className="text-xs">Тип ресурса<select className={cls} value={resourceKind} onChange={(e)=>setResourceKind(e.target.value)}><option value="staff">Специалист</option><option value="room">Кабинет</option><option value="box">Бокс</option><option value="equipment">Оборудование</option></select></label>
        <label className="text-xs">Филиал ресурса<select className={cls} value={resourceBranch} onChange={(e)=>setResourceBranch(e.target.value)}><option value="">Без филиала</option>{option.branches.map((b)=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label className="text-xs">Сотрудник ресурса<select className={cls} value={resourceStaff} onChange={(e)=>setResourceStaff(e.target.value)}><option value="">Без сотрудника</option>{people.map((b)=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <Button disabled={!resourceName.trim()} onClick={()=>void createBusinessCalendarResource({name:resourceName,kind:resourceKind,branchId:resourceBranch||undefined,staffId:resourceStaff||undefined}).then((r)=>{if(r.ok){setResourceName("");onChange();}else onError(r.error);})}>Сохранить ресурс</Button>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <label className="text-xs">Тип графика<select className={cls} value={kind} onChange={(e)=>{setKind(e.target.value as "branches"|"staff");setId("");setWeekly({});}}><option value="branches">Филиал</option><option value="staff">Специалист</option></select></label>
        <label className="text-xs">Объект графика<select className={cls} value={id} onChange={(e)=>setId(e.target.value)}><option value="">Выберите</option>{(kind==="staff"?people:option.branches).map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      </div>
      {id && <div className="grid gap-2">
        {days.map(([k,dayName])=><div key={k} className="flex flex-wrap items-center gap-2">
          <strong className="w-8 text-xs">{dayName}</strong>
          {(weekly[k]??[]).map((w,i)=><span className="flex gap-1" key={i}><Input aria-label={dayName+" начало"} type="time" value={w.start} onChange={(e)=>patchWindow(k,i,"start",e.target.value)} /><Input aria-label={dayName+" окончание"} type="time" value={w.end} onChange={(e)=>patchWindow(k,i,"end",e.target.value)} /><Button size="sm" onClick={()=>setWeekly((v)=>({...v,[k]:(v[k]??[]).filter((_,j)=>i!==j)}))}>Убрать</Button></span>)}
          <Button size="sm" onClick={()=>setWeekly((v)=>({...v,[k]:[...(v[k]??[]),{start:"09:00",end:"17:00"}]}))}>Интервал</Button>
        </div>)}
        <Button onClick={()=>void calendarSchedule(kind,id,weekly).then((r)=>r.ok?onChange():onError(r.error))}>Сохранить недельный график</Button>
      </div>}
      <h3 className="text-sm font-medium">Исключение на {day}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Тип исключения" className={cls+" !w-auto"} value={scope} onChange={(e)=>{setScope(e.target.value as typeof scope);setExId("");}}><option value="branchId">Филиал</option><option value="resourceId">Ресурс</option></select>
        <select aria-label="Объект исключения" className={cls+" !w-auto"} value={exId} onChange={(e)=>setExId(e.target.value)}><option value="">Выберите</option>{(scope==="branchId"?option.branches:option.resources).map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <label className="text-xs"><input type="checkbox" checked={closed} onChange={(e)=>setClosed(e.target.checked)} /> Закрыт весь день</label>
        {!closed && <><Input aria-label="Исключение с" type="time" value={from} onChange={(e)=>setFrom(e.target.value)} /><Input aria-label="Исключение до" type="time" value={to} onChange={(e)=>setTo(e.target.value)} /></>}
        <Input aria-label="Причина исключения" placeholder="Отпуск, выходной, сокращённый день" maxLength={100} value={exLabel} onChange={(e)=>setExLabel(e.target.value)} />
        <Button disabled={!exId||!day} onClick={()=>void putCalendarException(day,scope,exId,closed?[]:[{start:from,end:to}],exLabel).then((r)=>{if(r.ok){refresh();onChange();}else onError(r.error);})}>Сохранить исключение</Button>
      </div>
      {list.filter((x)=>x.day===day).map((x)=><div key={x.id} className="flex items-center gap-2 text-xs">{x.label || "Исключение"}<Button size="sm" onClick={()=>void removeCalendarException(x.id).then((r)=>{if(r.ok){refresh();onChange();}else onError(r.error);})}>Снять</Button></div>)}
      <div className="grid gap-2 md:grid-cols-3">
        {([["bufferBeforeMin","Буфер до (мин)"],["bufferAfterMin","Буфер после (мин)"],["changeNoticeMin","Отмена / перенос не позднее (мин)"]] as const).map(([code,caption])=><label key={code} className="text-xs">{caption}<Input type="number" min={0} max={code==="changeNoticeMin"?1440:120} value={rule[code]} onChange={(e)=>setRule((x)=>({...x,[code]:Number(e.target.value)}))} /></label>)}
      </div>
      <Button onClick={()=>void saveCalendarRules(rule).then((r)=>r.ok?onChange():onError(r.error))}>Сохранить правила</Button>
    </div>
  </details>;
}

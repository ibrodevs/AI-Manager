"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Lock, Phone, Plus, Ticket as TicketIcon, UserPlus, UserX, X } from "lucide-react";
import { Button, CardAction, Checkbox, EmptyState, Field, Input, KanbanBoard, PageHeader, Pill, SectionTitle, Segmented, Select, Textarea, Tooltip, buttonClass, cn, toast, type KanbanColumn, type Tone } from "@all/ui";
import type { Appointment, Resource, Ticket, WaitlistEntry } from "@all/types";
import { addToWaitlist, cancelTicket, createAppointment, createCalendarResource, moveAppointment, updateAppointment, offerToNext, resolveOffer, setAppointmentStatus } from "@/lib/actions-1b";
import { DAY_HOURS, SLOT_MIN, calendarClock, nextFree } from "@/lib/calendar-clock";
import { useNow } from "@/lib/use-now";
import { useRealtime } from "@/lib/use-realtime";
import { useBoardLabels } from "@/lib/use-board-labels";
import { formatPhone, formatTime as baseFormatTime } from "@/lib/format";

type Data = {
  resources: Resource[];
  appointments: Appointment[];
  services: { id: string; name: string; durationMin: number }[];
  tickets: Ticket[];
  waitlist: WaitlistEntry[];
  branches: { id: string; name: string }[];
};

/** Данные клиента, с которыми открыли «Новую запись» из заявки или контакта */
export interface BookingPrefill { contactName?: string; contactPhone?: string; note?: string; service?: string }

const TimezoneContext = React.createContext("Asia/Bishkek");
function useCalendarClock() {
  const timezone = React.useContext(TimezoneContext);
  return React.useMemo(() => ({ ...calendarClock(timezone), formatTime: (iso: string) => baseFormatTime(iso, timezone) }), [timezone]);
}
const STEP = SLOT_MIN;
const [DAY_START, DAY_END] = DAY_HOURS;
const ROW_PX = 18; // высота 15-минутного слота: час — 72 px
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAYS_RU = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

/** Цвет услуги по её месту в списке услуг: не меняется, когда записей становится больше или меньше */
const CAL_COLORS = 6;
const colorFor = (services: Data["services"], id?: string) => { const i = services.findIndex((x) => x.id === id); return `var(--cal-${i < 0 ? CAL_COLORS : (i % CAL_COLORS) + 1})`; };
const STATUS_LOOK: Record<Appointment["status"], { tone: Tone; look?: "solid" | "outline" }> = {
  held: { tone: "warning" }, booked: { tone: "info" }, cancelled: { tone: "neutral", look: "outline" }, done: { tone: "success", look: "solid" }, no_show: { tone: "danger" }, blocked: { tone: "neutral" },
};
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** «Сегодня, 15:30–16:15», «Суббота, 26 декабря, 11:00» */
function useWhen() {
  const t = useTranslations("calendar");
  const { dayStart, formatTime, timezone } = useCalendarClock();
  return React.useCallback((a: Pick<Appointment, "startsAt" | "endsAt">, range = false) => {
    const at = Date.parse(a.startsAt);
    const day = dayStart(at) === dayStart(Date.now()) ? t("today") : cap(new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" }).format(new Date(at)));
    return `${day}, ${formatTime(a.startsAt)}${range ? `–${formatTime(a.endsAt)}` : ""}`;
  }, [t, dayStart, formatTime, timezone]);
}

export function CalendarView({ data, timezone = "Asia/Bishkek", canManageResources = false, canEdit = false, prefill }: { data: Data; timezone?: string; canManageResources?: boolean; canEdit?: boolean; prefill?: BookingPrefill }) {
  return <TimezoneContext.Provider value={timezone}><CalendarContent key={timezone} data={data} canManageResources={canManageResources} canEdit={canEdit} prefill={prefill} /></TimezoneContext.Provider>;
}

interface Draft { resourceId: string; startsAt: number; prefill?: BookingPrefill }

function CalendarContent({ data: initial, canManageResources, canEdit, prefill }: { data: Data; canManageResources: boolean; canEdit: boolean; prefill?: BookingPrefill }) {
  const { dayStart, localDate, fromLocal, timezone } = useCalendarClock();
  const t = useTranslations("calendar");
  const router = useRouter();
  const [data, setData] = React.useState(() => ({ ...initial, appointments: initial.appointments.filter((a) => a.status !== "cancelled") }));
  React.useEffect(() => setData({ ...initial, appointments: initial.appointments.filter((a) => a.status !== "cancelled") }), [initial]);
  const [mode, setMode] = React.useState<"appointments" | "tickets">("appointments");
  const [view, setView] = React.useState<"day" | "week" | "month" | "board">("day");
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [selected, setSelected] = React.useState<Appointment | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft | null>(() => {
    const first = initial.resources[0];
    if (!canEdit || !prefill || !first) return null;
    const busy = initial.appointments.filter((a) => a.resourceId === first.id && a.status !== "cancelled" && a.status !== "no_show");
    return { resourceId: first.id, startsAt: nextFree(dayStart, busy, serviceFor(initial.services, prefill.service)?.durationMin ?? 60), prefill };
  });
  const [day, setDay] = React.useState(() => dayStart(draft?.startsAt ?? Date.now()));
  const [resourceOpen, setResourceOpen] = React.useState(false);
  const [asksOpen, setAsksOpen] = React.useState(false);
  const now = useNow();

  useRealtime((e) => {
    if (e.type === "appointment.changed") {
      setData((d) => ({ ...d, appointments: [...d.appointments.filter((a) => a.id !== e.appointment.id), e.appointment].filter((a) => a.status !== "cancelled") }));
    }
    if (e.type === "waitlist.changed") router.refresh();
  });

  const resources = data.resources.filter((r) => !hidden.has(r.id));
  const days = view !== "week" ? [day] : Array.from({ length: 7 }, (_, i) => dayStart(day - ((localDate(day).getUTCDay() + 6) % 7) * 24 * HOUR) + i * 24 * HOUR);
  const columns = days.flatMap((d) => resources.map((r) => ({ day: d, resource: r })));

  const onMove = async (a: Appointment, resourceId: string, startsAt: number) => {
    if (!canEdit) return;
    const r = await moveAppointment(a.id, { resourceId, startsAt: new Date(startsAt).toISOString() });
    if (!r.ok) { toast.error(r.error); return; }
    setData((d) => ({ ...d, appointments: d.appointments.map((x) => x.id === a.id ? r.data! : x) }));
    setSelected((selected) => selected?.id === a.id ? r.data! : selected);
    toast(t("moved"));
  };

  const replace = (a: Appointment) => setData((d) => ({ ...d, appointments: d.appointments.map((x) => (x.id === a.id ? a : x)).filter((x) => x.status !== "cancelled") }));
  const open = (a: Appointment) => { setResourceOpen(false); setDraft(null); setEditing(false); setAsksOpen(false); setSelected(a); };
  const closePanel = () => { setSelected(null); setDraft(null); setResourceOpen(false); setEditing(false); };
  const newResource = () => { closePanel(); setResourceOpen(true); };
  // Время, которое собрал AI или коллега, а клиенту ещё не подтвердили
  const asks = canEdit ? data.appointments.filter((a) => a.status === "held" && Date.parse(a.startsAt) > now && a.id !== selected?.id).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) : [];
  const panel = !!(selected || draft || resourceOpen);
  const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, ...o }).format(new Date(ms));
  const date = view === "week"
    ? new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, day: "numeric", month: "long" }).formatRange(new Date(days[0]!), new Date(days[6]!))
    : view === "month" ? cap(fmt(day, { month: "long", year: localDate(day).getUTCFullYear() !== localDate(now).getUTCFullYear() ? "numeric" : undefined }))
    : cap(fmt(day, { weekday: "long", day: "numeric", month: "long" }));
  const shown = data.appointments.filter((a) => days.includes(dayStart(Date.parse(a.startsAt))) && !hidden.has(a.resourceId));
  // Услуг бывает больше, чем цветов: в подписи цвет объясняем всеми услугами дня, которые его носят
  const legend = [...data.services.filter((x) => shown.some((a) => a.serviceId === x.id && a.status !== "blocked"))
    .reduce((m, x) => m.set(colorFor(data.services, x.id), [...(m.get(colorFor(data.services, x.id)) ?? []), x.name]), new Map<string, string[]>())];
  const noResources = data.resources.length === 0 ? (canManageResources ? "noResourcesOwner" : "noResources") : "selectResource";
  const step = (dir: 1 | -1) => setDay((d) => {
    if (view !== "month") return dayStart(d + dir * (view === "week" ? 7 : 1) * 24 * HOUR + 12 * HOUR);
    // Месяцы разной длины: шагаем по календарю, а не на 30 суток, и держимся первого числа
    const l = localDate(d);
    return fromLocal(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + dir, 1));
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} meta={mode === "appointments" ? date : undefined}
        action={mode === "appointments" && canEdit && (resources.length === 0
          ? <Tooltip content={t(noResources)}><span><Button variant="primary" icon={<Plus />} disabled>{t("newAppt")}</Button></span></Tooltip>
          : <Button variant="primary" icon={<Plus />} onClick={() => { closePanel(); setDraft({ resourceId: resources[0]!.id, startsAt: day + 10 * HOUR }); }}>{t("newAppt")}</Button>)} />
      <div className="flex min-h-0 flex-1">
        {/* Слева: месяц, кто принимает, что значат цвета. На узком экране уступает место открытой записи */}
        {mode === "appointments" && (
          <aside className={cn("flex w-[204px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-line px-3 py-3.5 max-lg:hidden", (panel || asks.length > 0) && "max-[1360px]:hidden")}>
            <MiniCalendar key={localDate(day).toISOString().slice(0, 7)} day={day} now={now} onPick={setDay} appointments={data.appointments} />
            <fieldset className="flex flex-col gap-0.5">
              <legend className="sr-only">{t("resources")}</legend>
              <SectionTitle aside={canManageResources && <button type="button" onClick={newResource} aria-label={t("addResource")} title={t("addResource")} className="inline-flex size-[26px] items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg"><Plus className="size-4" /></button>}>{t("resources")}</SectionTitle>
              {data.resources.map((r) => (
                <label key={r.id} className="flex min-h-[30px] items-center gap-2 text-[13px]">
                  <Checkbox checked={!hidden.has(r.id)} onChange={() => setHidden((h) => { const n = new Set(h); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="tabular-nums text-fg-muted">{data.appointments.filter((a) => a.resourceId === r.id && dayStart(Date.parse(a.startsAt)) === day && a.status !== "blocked").length}</span>
                </label>
              ))}
            </fieldset>
            {view !== "board" && (
              <div className="flex flex-col gap-2 text-[13px] leading-[18px]">
                <SectionTitle>{t("legend")}</SectionTitle>
                {legend.map(([color, names]) => <Legend key={color} mark={<span className="size-4 rounded-[5px]" style={{ background: color }} />}>{names.map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n)).join(", ")}</Legend>)}
                <Legend mark={<span className="size-4 rounded-[5px] border border-line-strong" />}>{t("legendPast")}</Legend>
                <Legend mark={<span className="size-4 rounded-[5px] border border-dashed border-fg-muted" />}>{t("legendHeld")}</Legend>
                <Legend mark={<span className="size-[7px] rounded-full bg-ai-solid" />}>{t("legendAi")}</Legend>
              </div>
            )}
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-1.5 px-3 py-2">
            {mode === "appointments" && <>
              <Button size="icon-sm" variant="ghost" aria-label="Назад" onClick={() => step(-1)}><ChevronLeft /></Button>
              <Button size="sm" className="border-line" onClick={() => setDay(dayStart(Date.now()))}>{t("today")}</Button>
              <Button size="icon-sm" variant="ghost" aria-label="Вперёд" onClick={() => step(1)}><ChevronRight /></Button>
              <span className="text-[13px] font-semibold md:hidden">{date}</span>
              {asks.length > 0 && !panel && <Button size="sm" className="lg:hidden" onClick={() => setAsksOpen(true)}>{t("asks")}<span className="font-bold tabular-nums text-warning">{asks.length}</span></Button>}
              {canManageResources && <Button size="icon-sm" variant="ghost" className="lg:hidden max-md:ml-auto" aria-label={t("addResource")} title={t("addResource")} onClick={newResource}><UserPlus /></Button>}
            </>}
            <div className="ml-auto flex items-center gap-1.5 max-md:w-full max-md:flex-wrap max-md:justify-between max-md:[&_[role=radio]]:px-2.5">
              <Segmented label={t("modeLabel")} value={mode} onChange={(v) => { closePanel(); setMode(v); }} items={[{ value: "appointments", label: t("mode.appointments") }, { value: "tickets", label: t("mode.tickets"), icon: <TicketIcon className="max-md:hidden" /> }]} />
              {mode === "appointments" && <Segmented label={t("scale")} value={view} onChange={setView} items={[{ value: "day", label: t("day") }, { value: "week", label: t("week") }, { value: "month", label: t("month") }, { value: "board", label: t("board") }]} />}
            </div>
          </div>
          {mode === "tickets" ? <TicketsMode tickets={data.tickets} waitlist={data.waitlist} />
            : resources.length === 0 ? <EmptyState title={t(noResources)} action={canManageResources && data.resources.length === 0 ? <Button size="sm" onClick={newResource}>{t("addResource")}</Button> : undefined} />
            : view === "month" ? <>
                <MonthGrid day={day} now={now} services={data.services} appointments={data.appointments.filter((a) => !hidden.has(a.resourceId))}
                  selectedId={selected?.id} onSelect={open} onPickDay={(d) => { setDay(d); setView("day"); }} />
                <MonthList key={localDate(day).toISOString().slice(0, 7)} day={day} now={now} services={data.services} appointments={data.appointments.filter((a) => !hidden.has(a.resourceId))} onPickDay={(d) => { setDay(d); setView("day"); }} />
              </>
            : view === "board" ? <DayBoard day={day} now={now} appointments={data.appointments.filter((a) => !hidden.has(a.resourceId))} resources={data.resources} selectedId={selected?.id} onOpen={open} canEdit={canEdit} onChanged={replace} />
            : <Grid columns={columns} services={data.services} appointments={data.appointments} now={now} multiDay={view === "week"} selectedId={selected?.id} canEdit={canEdit}
                onSelect={open} onSlot={(resourceId, startsAt) => { if (!canEdit) return; setSelected(null); setResourceOpen(false); setEditing(false); setDraft((d) => ({ ...d, resourceId, startsAt })); }} onMove={onMove} />}
        </div>

        {/* Справа: открытая запись или форма, под ней — что нужно подтвердить */}
        {mode === "appointments" && (panel || asks.length > 0) && (
          <aside aria-label={t("panel")} className={cn("flex w-[300px] shrink-0 flex-col overflow-y-auto border-l border-line bg-bg max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full",
            !panel && !asksOpen && "max-lg:hidden", !panel && asksOpen && "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:shadow-[var(--shadow-pop)] max-md:fixed")}>
            {resourceOpen ? (
              <NewResource onClose={() => setResourceOpen(false)} onCreated={(resource) => { setData((d) => ({ ...d, resources: [...d.resources, resource] })); setResourceOpen(false); }} />
            ) : draft ? (
              <NewAppointment key="new" draft={draft} resources={data.resources} services={data.services} onClose={() => setDraft(null)}
                onCreated={(a) => { setData((d) => ({ ...d, appointments: [...d.appointments.filter((x) => x.id !== a.id), a] })); setDraft(null); setSelected(a); setDay(dayStart(Date.parse(a.startsAt))); }} />
            ) : selected && editing ? (
              <NewAppointment key={`edit_${selected.id}`} draft={{ resourceId: selected.resourceId, startsAt: Date.parse(selected.startsAt) }} existing={selected} resources={data.resources} services={data.services} onClose={() => setEditing(false)}
                onCreated={(a) => { replace(a); setSelected(a); setEditing(false); }} />
            ) : <>
              {selected && <AppointmentPanel key={selected.id} now={now} a={data.appointments.find((x) => x.id === selected.id) ?? selected} resource={data.resources.find((r) => r.id === selected.resourceId)} onClose={closePanel} canEdit={canEdit} onEdit={() => setEditing(true)}
                onChanged={(a) => { replace(a); if (a.status === "cancelled") setSelected(null); }} />}
              {asks.length > 0 && <Asks items={asks} ruled={!!selected} onClose={() => setAsksOpen(false)} onOpen={(a) => { setDay(dayStart(Date.parse(a.startsAt))); open(a); }} onChanged={replace} />}
            </>}
          </aside>
        )}
      </div>
    </div>
  );
}

/** Услуга из заявки — по названию; без неё первая в списке */
const serviceFor = (services: Data["services"], asked?: string) => {
  const q = asked?.toLowerCase();
  return q ? services.find((x) => x.name.toLowerCase().includes(q) || q.includes(x.name.toLowerCase())) : services[0];
};

function Legend({ mark, children }: { mark: React.ReactNode; children: React.ReactNode }) {
  return <span className="flex items-start gap-2"><span aria-hidden className="flex size-[18px] shrink-0 items-center justify-center">{mark}</span><span className="min-w-0">{children}</span></span>;
}

/** Очередь на подтверждение: одно нажатие — и клиент записан */
function Asks({ items, ruled, onClose, onOpen, onChanged }: { items: Appointment[]; ruled: boolean; onClose: () => void; onOpen: (a: Appointment) => void; onChanged: (a: Appointment) => void }) {
  const t = useTranslations("calendar");
  const tc = useTranslations("common");
  const when = useWhen();
  const [pending, setPending] = React.useState<string>();
  const confirm = async (a: Appointment) => {
    setPending(a.id);
    const r = await setAppointmentStatus(a.id, "booked");
    setPending(undefined);
    if (r.ok) { onChanged(r.data!); toast.success(t("confirmed")); } else toast.error(r.error);
  };
  return (
    <section className={cn("flex flex-col gap-2.5 px-4 py-4", ruled && "mx-4 border-t border-line px-0 max-md:hidden")}>
      <div className="flex items-baseline gap-2">
        <h2 className="font-display text-lg font-bold leading-[23px] tracking-[-0.03em]">{t("asks")}</h2><span className="tabular-nums text-fg-muted">{items.length}</span>
        <button type="button" onClick={onClose} aria-label={tc("close")} className="-mr-1.5 -mt-1 ml-auto inline-flex size-[30px] items-center justify-center self-start rounded-full text-fg-muted hover:bg-hover lg:hidden"><X className="size-4" /></button>
      </div>
      <p className="text-[13px] text-pretty text-fg-muted">{t("asksHint")}</p>
      <ul className="flex flex-col gap-2">
        {items.map((a) => (
          <li key={a.id} className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line p-3">
            <button type="button" onClick={() => onOpen(a)} className="flex flex-col text-left hover:underline hover:underline-offset-2">
              <span className="text-sm font-semibold">{a.serviceName}</span><span className="text-[13px] text-fg-muted">{a.contactName || formatPhone(a.contactPhone)}</span>
            </button>
            <span className="flex items-center justify-between gap-2 text-[13px]">
              <span className="min-w-0 font-semibold">{when(a)}</span>
              <Button size="sm" variant="primary" loading={pending === a.id} aria-label={`${t("confirmShort")}: ${a.serviceName}, ${when(a)}`} onClick={() => confirm(a)}>{t("confirmShort")}</Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Grid({ columns, services, appointments, now, multiDay, onSelect, onSlot, onMove, selectedId, canEdit }: {
  columns: { day: number; resource: Resource }[]; services: Data["services"]; appointments: Appointment[]; now: number; multiDay: boolean; selectedId?: string; canEdit: boolean;
  onSelect: (a: Appointment) => void; onSlot: (resourceId: string, startsAt: number) => void; onMove: (a: Appointment, resourceId: string, startsAt: number) => void;
}) {
  const { dayStart, localDate, formatTime } = useCalendarClock();
  const t = useTranslations("calendar");
  const slots = (DAY_END - DAY_START) * (60 / STEP);
  const [drag, setDrag] = React.useState<{ id: string; resourceId: string; day: number; slot: number } | null>(null);
  const scroller = React.useRef<HTMLDivElement>(null);
  // Открываем на текущем часе, неделю — ещё и на сегодняшнем дне: дальше прокруткой управляет человек
  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const first = multiDay ? columns.findIndex((c) => c.day === dayStart(Date.now())) : 0;
    el.scrollTo({ top: Math.max(0, (localDate(Date.now()).getUTCHours() - DAY_START - 1) * 4 * ROW_PX), left: first > 0 ? ((el.scrollWidth - 52) / columns.length) * first : 0 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localDate, multiDay]);
  const slotTime = (day: number, slot: number) => day + (DAY_START * 60 + slot * STEP) * MIN;
  const colW = multiDay ? 120 : 150;
  const today = dayStart(now);
  const offsetOf = (day: number, at: number) => ((at - day) / MIN - DAY_START * 60) / STEP * ROW_PX;
  const nowTop = columns.some((c) => c.day === today) ? Math.round(offsetOf(today, now)) : -1;
  const showNow = nowTop >= 0 && nowTop <= slots * ROW_PX;

  return (
    <div ref={scroller} className="relative min-h-0 flex-1 overflow-auto">
      <div className="grid" style={{ gridTemplateColumns: `52px repeat(${columns.length}, minmax(${colW}px, 1fr))` }}>
        {/* Шапка: кто принимает */}
        <div className="sticky left-0 top-0 z-20 border-y border-line bg-bg" />
        {columns.map((c) => (
          <div key={`${c.day}_${c.resource.id}`} className="sticky top-0 z-10 flex min-h-[38px] min-w-0 flex-col justify-center border-y border-l border-line bg-bg px-2.5 py-1.5">
            <span className="truncate text-sm font-semibold leading-5">{c.resource.name}</span>
            {multiDay && <span className={cn("text-xs leading-4", c.day === today ? "font-semibold text-info" : "text-fg-muted")}>{DAYS_RU[localDate(c.day).getUTCDay()]}, {localDate(c.day).getUTCDate()}</span>}
          </div>
        ))}
        {/* Шкала времени */}
        <div className="sticky left-0 z-10 bg-bg">
          {Array.from({ length: DAY_END - DAY_START }, (_, i) => (
            <div key={i} className="relative" style={{ height: ROW_PX * 4 }}>
              {i > 0 && <span className="absolute -top-2 right-2 font-mono text-xs leading-4 text-fg-muted">{DAY_START + i}:00</span>}
            </div>
          ))}
          {showNow && <span suppressHydrationWarning className="absolute left-1 rounded-full bg-info-solid px-1.5 font-mono text-[11px] font-semibold leading-[18px] text-info-solid-fg" style={{ top: nowTop - 9 }}>{formatTime(new Date(now).toISOString())}</span>}
        </div>
        {columns.map((c) => {
          const colAppts = appointments.filter((a) => a.resourceId === c.resource.id && dayStart(new Date(a.startsAt).getTime()) === c.day);
          return (
            <div key={`${c.day}_${c.resource.id}`} className="relative border-l border-line" style={{ height: slots * ROW_PX }}
              onDragOver={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); const slot = Math.max(0, Math.min(slots - 1, Math.floor((e.clientY - r.top) / ROW_PX))); setDrag((d) => d && { ...d, resourceId: c.resource.id, day: c.day, slot }); }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/appt");
                const a = appointments.find((x) => x.id === id);
                const r = e.currentTarget.getBoundingClientRect();
                const grab = Number(e.dataTransfer.getData("text/offset") || 0);
                const slot = Math.max(0, Math.floor((e.clientY - r.top - grab) / ROW_PX));
                setDrag(null);
                if (a) onMove(a, c.resource.id, slotTime(c.day, slot));
              }}>
              {/* Свободное время: наведение показывает, во сколько, клик — новая запись */}
              {Array.from({ length: slots }, (_, s) => {
                const tStart = slotTime(c.day, s);
                const busy = colAppts.some((a) => new Date(a.startsAt).getTime() < tStart + STEP * MIN && new Date(a.endsAt).getTime() > tStart);
                const past = tStart + STEP * MIN < now;
                const label = formatTime(new Date(tStart).toISOString());
                return (
                  <button key={s} type="button" disabled={!canEdit || busy || past} aria-label={`${c.resource.name} ${label}`} data-time={label}
                    onClick={() => onSlot(c.resource.id, tStart)}
                    className={cn("block w-full px-2.5 text-left font-mono text-[11px] text-info", s % 4 === 3 && "border-b border-line", canEdit && !busy && !past && "hover:bg-info-bg hover:before:content-[attr(data-time)] focus-visible:before:content-[attr(data-time)]")}
                    style={{ height: ROW_PX }} />
                );
              })}
              {drag && drag.resourceId === c.resource.id && drag.day === c.day && (
                <div className="pointer-events-none absolute inset-x-1 z-[7] rounded-[var(--radius-ui)] border-2 border-dashed border-focus" style={{ top: drag.slot * ROW_PX, height: 4 * ROW_PX }} />
              )}
              {showNow && c.day === today && <div aria-hidden suppressHydrationWarning className="pointer-events-none absolute inset-x-0 z-[5] h-0.5 bg-focus" style={{ top: nowTop - 1 }} />}
              {colAppts.map((a) => {
                const starts = Date.parse(a.startsAt), ends = Date.parse(a.endsAt);
                const top = offsetOf(c.day, starts);
                const h = Math.min(slots * ROW_PX - top - 2, Math.max(ROW_PX * 1.5, (ends - starts) / MIN / STEP * ROW_PX - 2));
                const blocked = a.status === "blocked";
                const over = !blocked && (a.status === "done" || a.status === "no_show" || ends <= now);
                const oneLine = h < 2.5 * ROW_PX;
                const client = a.contactName || formatPhone(a.contactPhone);
                return (
                  <button key={a.id} type="button" draggable={canEdit && !blocked && ["held", "booked"].includes(a.status)} aria-pressed={selectedId === a.id}
                    onDragStart={(e) => { e.dataTransfer.setData("text/appt", a.id); e.dataTransfer.setData("text/offset", String(e.clientY - e.currentTarget.getBoundingClientRect().top)); setDrag({ id: a.id, resourceId: c.resource.id, day: c.day, slot: 0 }); }}
                    onDragEnd={() => setDrag(null)}
                    onClick={() => onSelect(a)}
                    className={cn("absolute left-1 right-1.5 z-[6] flex flex-col overflow-hidden rounded-[var(--radius-ui)] border px-2 py-1 text-left text-xs leading-4 text-fg",
                      blocked ? "border-transparent bg-active text-fg-muted" : over ? "border-line-strong bg-bg text-fg-muted" : a.status === "held" ? "border-dashed border-fg-muted" : "border-transparent",
                      selectedId === a.id && "border-solid border-focus shadow-[0_0_0_1px_var(--focus)]")}
                    style={{ top: top + 1, height: h, background: blocked || over ? undefined : colorFor(services, a.serviceId) }}>
                    <span className="flex w-full items-center gap-1.5 text-[13px] font-semibold leading-[17px]">
                      {blocked && <Lock className="size-3 shrink-0" aria-hidden />}
                      <span className={cn("min-w-0 flex-1 truncate", a.status === "no_show" && "line-through")}>{blocked ? a.note || t("blocked") : oneLine ? `${a.serviceName}, ${client.split(" ")[0]}` : a.serviceName}</span>
                      {a.createdByAi && !blocked && <span role="img" aria-label={t("legendAi")} title={t("legendAi")} className="size-[7px] shrink-0 rounded-full bg-ai-solid" />}
                    </span>
                    {!blocked && <span className={cn("w-full truncate", oneLine && "sr-only")}>{formatTime(a.startsAt)} {client}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Вид «Месяц»: загрузка наперёд, когда день и неделя уже не отвечают на вопрос «когда свободно».
 * Запись открывается в той же панели, что и в дне; клик по числу уводит в день — там её можно двигать.
 */
function MonthGrid({ day, now, services, appointments, selectedId, onSelect, onPickDay }: {
  day: number; now: number; services: Data["services"]; appointments: Appointment[]; selectedId?: string;
  onSelect: (a: Appointment) => void; onPickDay: (day: number) => void;
}) {
  const { dayStart, localDate, fromLocal, formatTime } = useCalendarClock();
  const t = useTranslations("calendar");
  const m = localDate(day);
  const [year, month] = [m.getUTCFullYear(), m.getUTCMonth()];
  const firstDow = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const daysIn = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const weeks = Math.ceil((firstDow + daysIn) / 7);
  const today = dayStart(now);
  const open = dayStart(day);
  // Записи дня берём один раз: в сетке месяца ячеек до 42
  const byDay = new Map<number, Appointment[]>();
  for (const a of appointments) {
    const d = dayStart(Date.parse(a.startsAt));
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto max-md:hidden">
      <div data-testid="month-grid" className="grid min-w-[700px] grid-cols-7 border-t border-line">
        {DAYS_RU.slice(1).concat(DAYS_RU[0]!).map((d) => (
          <div key={d} className="sticky top-0 z-10 border-b border-l border-line bg-bg px-2 py-1.5 text-xs font-semibold leading-4 text-fg-muted first:border-l-0">{d}</div>
        ))}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const date = i - firstDow + 1;
          const cell = fromLocal(Date.UTC(year, month, date));
          const outside = date < 1 || date > daysIn;
          const items = (byDay.get(cell) ?? []).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
          const shown = items.slice(0, 3);
          const label = cap(new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(Date.UTC(year, month, date))));
          return (
            <div key={i} className={cn("flex min-h-[112px] flex-col gap-1 border-b border-l border-line p-1.5 [&:nth-child(7n+1)]:border-l-0", outside && "bg-subtle", cell === open && !outside && "bg-selected")}>
              {!outside && (
                <>
                  <button type="button" onClick={() => onPickDay(cell)} aria-label={label}
                    className={cn("inline-flex size-6 shrink-0 items-center justify-center self-start rounded-full text-[13px] tabular-nums hover:bg-hover",
                      cell === today ? "bg-info-solid font-bold text-info-solid-fg hover:bg-info-solid" : "font-medium text-fg-secondary")}>
                    {date}
                  </button>
                  {shown.map((a) => {
                    const blocked = a.status === "blocked";
                    const over = !blocked && (a.status === "done" || a.status === "no_show" || Date.parse(a.endsAt) <= now);
                    const client = a.contactName || formatPhone(a.contactPhone);
                    return (
                      <button key={a.id} type="button" onClick={() => onSelect(a)} aria-pressed={selectedId === a.id}
                        className={cn("flex w-full items-center gap-1.5 overflow-hidden rounded-[7px] border px-1.5 py-0.5 text-left text-xs leading-[18px] text-fg",
                          blocked ? "border-transparent bg-active text-fg-muted" : over ? "border-line-strong bg-bg text-fg-muted" : a.status === "held" ? "border-dashed border-fg-muted" : "border-transparent",
                          selectedId === a.id && "border-solid border-focus shadow-[0_0_0_1px_var(--focus)]")}
                        style={{ background: blocked || over ? undefined : colorFor(services, a.serviceId) }}>
                        {blocked && <Lock className="size-3 shrink-0" aria-hidden />}
                        {!blocked && <span className="shrink-0 font-mono text-[11px] tabular-nums">{formatTime(a.startsAt)}</span>}
                        <span className={cn("min-w-0 flex-1 truncate", a.status === "no_show" && "line-through")}>{blocked ? a.note || t("blocked") : client}</span>
                        {a.createdByAi && !blocked && <span role="img" aria-label={t("legendAi")} title={t("legendAi")} className="size-[7px] shrink-0 rounded-full bg-ai-solid" />}
                      </button>
                    );
                  })}
                  {items.length > shown.length && (
                    <button type="button" onClick={() => onPickDay(cell)} className="self-start rounded-full px-1.5 text-xs leading-[18px] text-fg-muted hover:bg-hover hover:text-fg">
                      {t("monthMore", { count: items.length - shown.length })}
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Месяц на телефоне: список дней вместо сетки, которая на 390 px сжималась до четырёх колонок из семи.
 * День целиком — одна кнопка: нажатие открывает его, как число в сетке. Границы дня — по часам компании.
 */
function MonthList({ day, now, services, appointments, onPickDay }: { day: number; now: number; services: Data["services"]; appointments: Appointment[]; onPickDay: (day: number) => void }) {
  const { dayStart, localDate, fromLocal, formatTime } = useCalendarClock();
  const t = useTranslations("calendar");
  const m = localDate(day);
  const [year, month] = [m.getUTCFullYear(), m.getUTCMonth()];
  const today = dayStart(now);
  const open = dayStart(day);
  const scroller = React.useRef<HTMLOListElement>(null);
  // Открываем на выбранном дне (в текущем месяце это сегодня): прошедшее остаётся выше
  React.useEffect(() => {
    const el = scroller.current, row = el?.querySelector<HTMLElement>("[data-open]");
    if (el && row) el.scrollTop = row.offsetTop;
  }, []);
  const days = Array.from({ length: new Date(Date.UTC(year, month + 1, 0)).getUTCDate() }, (_, i) => {
    const start = fromLocal(Date.UTC(year, month, i + 1));
    const items = appointments.filter((a) => dayStart(Date.parse(a.startsAt)) === start).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { date: i + 1, start, booked: items.filter((a) => a.status !== "blocked"), blocked: items.filter((a) => a.status === "blocked") };
  });
  return (
    <ol ref={scroller} data-testid="month-list" className="relative min-h-0 flex-1 overflow-y-auto border-t border-line md:hidden">
      {days.map((d) => (
        <li key={d.date} data-open={d.start === open ? "" : undefined} className="border-b border-line last:border-b-0">
          <button type="button" onClick={() => onPickDay(d.start)} className={cn("flex min-h-12 w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-hover", d.start === open && "bg-selected")}>
            <span className="flex w-[60px] shrink-0 items-center gap-1.5">
              <span className={cn("flex size-7 items-center justify-center rounded-full text-[15px] tabular-nums", d.start === today ? "bg-info-solid font-bold text-info-solid-fg" : d.start < today ? "font-medium text-fg-muted" : "font-semibold")}>{d.date}</span>
              <span className="text-[13px] text-fg-muted">{DAYS_RU[localDate(d.start).getUTCDay()]}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className={cn("text-[13px] leading-7", d.booked.length ? "font-semibold" : "text-fg-muted")}>{d.booked.length ? t("monthCount", { count: d.booked.length }) : t("monthEmpty")}</span>
              {d.booked.slice(0, 2).map((a) => {
                const over = a.status === "done" || a.status === "no_show" || Date.parse(a.endsAt) <= now;
                return (
                  <span key={a.id} className={cn("flex items-center gap-1.5 rounded-[7px] border px-2 py-0.5 text-[13px] leading-5", over ? "border-line-strong bg-bg text-fg-muted" : a.status === "held" ? "border-dashed border-fg-muted text-fg" : "border-transparent text-fg")}
                    style={{ background: over ? undefined : colorFor(services, a.serviceId) }}>
                    <span className="shrink-0 font-mono text-xs tabular-nums">{formatTime(a.startsAt)}</span>
                    <span className={cn("min-w-0 flex-1 truncate", a.status === "no_show" && "line-through")}>{a.contactName || formatPhone(a.contactPhone)}</span>
                    {a.createdByAi && <span role="img" aria-label={t("legendAi")} className="size-[7px] shrink-0 rounded-full bg-ai-solid" />}
                  </span>
                );
              })}
              {d.booked.length > 2 && <span className="text-xs leading-[18px] text-fg-muted">{t("monthMore", { count: d.booked.length - 2 })}</span>}
              {d.blocked.length > 0 && <span className="flex items-center gap-1.5 text-xs leading-[18px] text-fg-muted"><Lock className="size-3 shrink-0" aria-hidden /><span className="truncate">{d.blocked.map((a) => a.note || t("blocked")).join(", ")}</span></span>}
            </span>
            <ChevronRight className="mt-1.5 size-4 shrink-0 text-fg-faint" aria-hidden />
          </button>
        </li>
      ))}
    </ol>
  );
}

type DayCol = "upcoming" | "soon" | "done" | "no_show";

/** Доска дня для ресепшена: кто скоро придёт, кто пришёл, кто не пришёл — отметка одним кликом или перетаскиванием */
function DayBoard({ day, now, appointments, resources, selectedId, onOpen, onChanged, canEdit }: { day: number; now: number; appointments: Appointment[]; resources: Resource[]; selectedId?: string; onOpen: (a: Appointment) => void; onChanged: (a: Appointment) => void; canEdit: boolean }) {
  const { dayStart, formatTime } = useCalendarClock();
  const t = useTranslations("calendar");
  const items = appointments.filter((a) => dayStart(new Date(a.startsAt).getTime()) === day && a.status !== "blocked" && a.status !== "cancelled")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const colOf = (a: Appointment): DayCol =>
    a.status === "done" ? "done" : a.status === "no_show" ? "no_show" : new Date(a.startsAt).getTime() - now <= 30 * MIN ? "soon" : "upcoming";
  const columns: KanbanColumn<DayCol>[] = [
    { key: "upcoming", label: t("boardCols.upcoming"), tone: "neutral", hint: t("boardHints.upcoming") },
    { key: "soon", label: t("boardCols.soon"), tone: "warning", look: "solid", hint: t("boardHints.soon") },
    { key: "done", label: t("boardCols.done"), tone: "success", look: "solid" },
    { key: "no_show", label: t("boardCols.no_show"), tone: "danger", look: "solid", hint: t("boardHints.no_show") },
  ];
  const set = async (a: Appointment, status: Appointment["status"]) => {
    if (!canEdit) return;
    const r = await setAppointmentStatus(a.id, status);
    if (!r.ok) { toast.error(r.error); return; }
    onChanged(r.data!);
    toast(t(`status.${status}`));
  };
  return (
    <KanbanBoard columns={columns} items={items} getId={(a) => a.id} getColumn={colOf} activeId={selectedId} onOpen={onOpen} storageKey="calendar:board" labels={useBoardLabels()}
      onMove={(a, to) => { if (canEdit && a.status === "booked") void set(a, to === "done" ? "done" : to === "no_show" ? "no_show" : "booked"); }}
      renderCard={(a) => {
        const late = a.status === "booked" && new Date(a.startsAt).getTime() < now - 10 * MIN;
        return (
          <>
            <div className="flex min-h-[18px] items-center gap-2 text-xs leading-[18px]">
              <span className="font-mono font-semibold">{formatTime(a.startsAt)}</span>
              <span className="min-w-0 flex-1 truncate text-fg-muted">{resources.find((r) => r.id === a.resourceId)?.name}</span>
              {late && <Pill tone="danger" look="solid" className="h-[18px] px-2 font-semibold">{t("late")}</Pill>}
              {a.createdByAi && <span role="img" aria-label={t("legendAi")} title={t("legendAi")} className="size-[7px] shrink-0 rounded-full bg-ai-solid" />}
            </div>
            <p className="line-clamp-2 text-sm font-semibold leading-[19px] tracking-[-0.01em]">{a.serviceName}</p>
            <div className="flex min-h-7 items-center gap-1 text-[13px]">
              <span className="mr-auto min-w-0 truncate text-fg-muted">{a.contactName || formatPhone(a.contactPhone)}</span>
              {canEdit && a.status === "booked" && <>
                {a.contactPhone && <CardAction quiet title={t("call")} onClick={() => { window.location.href = `tel:${a.contactPhone}`; }}><Phone /></CardAction>}
                <CardAction quiet title={t("markNoShow")} onClick={() => set(a, "no_show")}><UserX /></CardAction>
                <CardAction onClick={() => set(a, "done")}><Check />{t("markDone")}</CardAction>
              </>}
            </div>
          </>
        );
      }} />
  );
}

function MiniCalendar({ day, now, onPick, appointments }: { day: number; now: number; onPick: (d: number) => void; appointments: Appointment[] }) {
  const { dayStart, localDate, fromLocal } = useCalendarClock();
  const [month, setMonth] = React.useState(() => { const d = localDate(day); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); });
  const m = new Date(month);
  const firstDow = (m.getUTCDay() + 6) % 7;
  const daysIn = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
  const today = dayStart(now);
  const busy = new Set(appointments.filter((a) => a.status !== "blocked").map((a) => dayStart(new Date(a.startsAt).getTime())));
  const nav = "inline-flex size-[26px] items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center">
        <h3 className="flex-1 truncate font-display text-[15px] font-bold leading-5 tracking-[-0.02em]">{cap(new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC", ...(m.getUTCFullYear() !== localDate(today).getUTCFullYear() ? { year: "numeric" } : {}) }).format(m))}</h3>
        <button type="button" aria-label="Предыдущий месяц" onClick={() => setMonth(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 1, 1))} className={nav}><ChevronLeft className="size-[15px]" /></button>
        <button type="button" aria-label="Следующий месяц" onClick={() => setMonth(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))} className={nav}><ChevronRight className="size-[15px]" /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs leading-[22px] text-fg-muted">{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {Array.from({ length: firstDow }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: daysIn }, (_, i) => {
          const d = fromLocal(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), i + 1));
          return (
            <button key={i} type="button" onClick={() => onPick(d)} aria-pressed={d === day} aria-label={new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }).format(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), i + 1))}
              className={cn("relative mx-auto size-[25px] rounded-full text-xs tabular-nums", d === day ? "bg-accent font-bold text-accent-fg" : "hover:bg-active", d === today && d !== day && "font-bold text-info")}>
              {i + 1}{busy.has(d) && d !== day && <span className="absolute bottom-0.5 left-1/2 size-[3px] -translate-x-1/2 rounded-full bg-fg-faint" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Шапка правой панели: заголовок и «закрыть»; на телефоне — стрелка назад */
function PanelHead({ title, sub, onClose }: { title: React.ReactNode; sub?: React.ReactNode; onClose: () => void }) {
  const tc = useTranslations("common");
  return (
    <div className="flex shrink-0 items-start gap-1 px-4 pt-4 max-md:flex-row-reverse max-md:justify-end">
      <div className="min-w-0 flex-1 max-md:pt-1.5">
        <h2 className="font-display text-lg font-bold leading-[23px] tracking-[-0.03em] text-balance">{title}</h2>
        {sub && <p className="pt-0.5 text-[13px] text-fg-muted">{sub}</p>}
      </div>
      <button type="button" onClick={onClose} aria-label={tc("close")} title="Esc" className="-mr-1.5 -mt-1 inline-flex size-[30px] shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover max-md:-ml-2 max-md:mr-1 max-md:size-10 max-md:text-fg"><X className="size-4 max-md:hidden" /><ArrowLeft className="size-5 md:hidden" /></button>
    </div>
  );
}

function NewResource({ onClose, onCreated }: { onClose: () => void; onCreated: (resource: Resource) => void }) {
  const t = useTranslations("calendar");
  const tc = useTranslations("common");
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<Resource["kind"]>("staff");
  const [error, setError] = React.useState<string>();
  const [pending, start] = React.useTransition();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHead title={t("addResource")} onClose={onClose} />
      <form className="flex flex-col gap-3 p-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
        const result = await createCalendarResource({ name, kind });
        if (!result.ok) { setError(result.error); return; }
        toast.success(t("resourceCreated"));
        onCreated(result.data!);
      }); }}>
        <Field label={t("resourceName")} htmlFor="calendar-resource-name"><Input id="calendar-resource-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required /></Field>
        <Field label={t("resourceKind")} htmlFor="calendar-resource-kind"><Select id="calendar-resource-kind" value={kind} onChange={(e) => setKind(e.target.value as Resource["kind"])}>
          {(["staff", "room", "equipment"] as const).map((value) => <option key={value} value={value}>{t(`resourceKinds.${value}`)}</option>)}
        </Select></Field>
        {error && <p className="rounded-[var(--radius-ui)] bg-danger-bg px-3 py-2 text-[13px] text-danger" role="alert">{error}</p>}
        <Button size="lg" variant="primary" className="justify-center" loading={pending} disabled={name.trim().length < 2}>{tc("create")}</Button>
      </form>
    </div>
  );
}

function NewAppointment({ draft, existing, resources, services, onClose, onCreated }: { draft: Draft; existing?: Appointment; resources: Resource[]; services: Data["services"]; onClose: () => void; onCreated: (a: Appointment) => void }) {
  const { localDate, fromLocal } = useCalendarClock();
  const t = useTranslations("calendar");
  const tc = useTranslations("common");
  const [block, setBlock] = React.useState(existing?.status === "blocked");
  const [resourceId, setResourceId] = React.useState(draft.resourceId);
  const guess = serviceFor(services, draft.prefill?.service);
  const [serviceId, setServiceId] = React.useState(existing?.serviceId ?? guess?.id ?? "");
  const [date, setDate] = React.useState(() => localDate(draft.startsAt).toISOString().slice(0, 10));
  const [time, setTime] = React.useState(() => localDate(draft.startsAt).toISOString().slice(11, 16));
  const [duration, setDuration] = React.useState(existing ? (Date.parse(existing.endsAt) - Date.parse(existing.startsAt)) / MIN : guess?.durationMin ?? 60);
  const [name, setName] = React.useState(existing?.contactName ?? draft.prefill?.contactName ?? "");
  const [phone, setPhone] = React.useState(existing?.contactPhone ?? draft.prefill?.contactPhone ?? "");
  const [note, setNote] = React.useState(existing?.note ?? draft.prefill?.note ?? "");
  const [error, setError] = React.useState<string>();
  const [pending, start] = React.useTransition();
  // Клик по другому времени в сетке переносит форму туда, а введённое о клиенте остаётся
  React.useEffect(() => {
    const at = localDate(draft.startsAt).toISOString();
    setResourceId(draft.resourceId); setDate(at.slice(0, 10)); setTime(at.slice(11, 16));
  }, [draft.resourceId, draft.startsAt, localDate]);
  const submit = () => start(async () => {
    setError(undefined);
    if (!block && !/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s()\-]/g, ""))) {
      setError("Телефон должен быть в международном формате, например +996555123456.");
      return;
    }
    const [year, month, day] = date.split("-").map(Number);
    const [h, mm] = time.split(":").map(Number);
    const startsAt = fromLocal(Date.UTC(year!, month! - 1, day!, h!, mm!));
    const input = { resourceId, serviceId: block ? undefined : serviceId, startsAt: new Date(startsAt).toISOString(), durationMin: duration, contactName: name.trim(), contactPhone: phone.trim(), note, block };
    const r = existing ? await updateAppointment(existing.id, input) : await createAppointment(input);
    if (!r.ok) { setError(r.error); return; }
    toast.success(t(existing ? "updated" : "created"));
    onCreated(r.data!);
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHead title={existing ? t("edit") : block ? t("block") : t("newAppt")} onClose={onClose} />
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        {!existing && <div><Segmented label={t("kind")} value={block ? "block" : "appt"} onChange={(v) => setBlock(v === "block")} items={[{ value: "appt", label: t("kindAppt") }, { value: "block", label: t("kindBlock") }]} /></div>}
        <Field label={t("staff")}><Select aria-label={t("staff")} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
        {!block && <Field label={t("service")}><Select aria-label={t("service")} required value={serviceId} onChange={(e) => { setServiceId(e.target.value); setDuration(services.find((s) => s.id === e.target.value)?.durationMin ?? 60); }}>{!serviceId && <option value="">Выберите услугу</option>}{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>}
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("date")}><Input type="date" aria-label={t("date")} required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={t("start")}><Input type="time" aria-label={t("start")} required step={900} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        </div>
        <Field label={t("duration")}><Input type="number" aria-label={t("duration")} required min={15} max={720} step={15} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></Field>
        {!block && <>
          <Field label={t("client")}><Input aria-label={t("client")} required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t("phone")}><Input aria-label={t("phone")} required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 555 123 456" /></Field>
        </>}
        <Field label={t("note")}><Textarea aria-label={t("note")} rows={2} className="field-sizing-content resize-none" value={note} onChange={(e) => setNote(e.target.value)} placeholder={block ? "Обед, выходной, ремонт подъёмника" : ""} /></Field>
        {error && <p className="rounded-[var(--radius-ui)] bg-danger-bg px-3 py-2 text-[13px] text-danger" role="alert">{error}</p>}
        <div className="mt-auto flex flex-col gap-2 pt-1 max-md:pb-2">
          {!block && <p className="text-xs text-pretty text-fg-muted">{t("awaitingNote")}</p>}
          <Button size="lg" variant="primary" loading={pending} disabled={pending || (!block && services.length === 0)} className="justify-center max-md:h-[50px] max-md:text-base">{existing ? t("save") : tc("create")}</Button>
        </div>
      </form>
    </div>
  );
}

function AppointmentPanel({ a, now, resource, onClose, onChanged, onEdit, canEdit }: { a: Appointment; now: number; resource?: Resource; onClose: () => void; onChanged: (a: Appointment) => void; onEdit: () => void; canEdit: boolean }) {
  const t = useTranslations("calendar");
  const when = useWhen();
  const blocked = a.status === "blocked";
  const started = Date.parse(a.startsAt) <= now;
  const set = async (status: Appointment["status"]) => { const r = await setAppointmentStatus(a.id, status); if (r.ok) onChanged(r.data!); else toast.error(r.error); };
  const half = "flex-1 basis-[122px] justify-center px-1";
  return (
    <section className="flex flex-col">
      <PanelHead title={blocked ? a.note || t("blocked") : a.serviceName} sub={`${when(a, true)}${resource ? `, ${resource.name}` : ""}`} onClose={onClose} />
      <div className="flex flex-col gap-3.5 p-4 pt-3">
        {!blocked && <Pill {...STATUS_LOOK[a.status]} className="h-[26px] w-fit">{t(`status.${a.status}`)}</Pill>}
        {!blocked && (
          <dl className="flex flex-col gap-2.5">
            {(a.contactName || a.contactPhone) && <Detail label={t("client")}>{a.contactName}{a.contactPhone && <a href={`tel:${a.contactPhone}`} className="block font-mono text-[13px] font-normal text-fg-muted hover:text-fg">{formatPhone(a.contactPhone)}</a>}</Detail>}
            <Detail label={t("bookedBy")}>{a.createdByAi ? <span className="text-ai">AI</span> : t("byStaff")}</Detail>
            {a.note && <Detail label={t("note")}><span className="font-normal text-pretty">{a.note}</span></Detail>}
          </dl>
        )}
        {canEdit && (
          <div className="flex flex-wrap gap-1.5">
            {a.status === "held" && <Button size="lg" variant="primary" className="w-full justify-center" onClick={() => set("booked")}>{t("confirm")}</Button>}
            {a.status === "booked" && <>
              <Button variant={started ? "primary" : "secondary"} className={half} icon={<Check />} onClick={() => set("done")}>{t("markDone")}</Button>
              <Button className={half} onClick={() => set("no_show")}>{t("markNoShow")}</Button>
            </>}
            {["held", "booked"].includes(a.status) && <>
              <Button className={half} onClick={onEdit}>{t("edit")}</Button>
              <Button className={half} onClick={() => set("cancelled")}>{t("cancel")}</Button>
            </>}
            {blocked && <Button className={half} onClick={() => set("cancelled")}>{t("unblock")}</Button>}
          </div>
        )}
        {canEdit && ["held", "booked"].includes(a.status) && <p className="text-xs text-pretty text-fg-muted max-md:hidden">{t("dragHint")}</p>}
      </div>
    </section>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col"><dt className="text-xs leading-[17px] text-fg-muted">{label}</dt><dd className="text-sm font-medium">{children}</dd></div>;
}

/** Режим «Талоны» (поликлиники): партии талонов с временем открытия, «талонов нет», лист ожидания по специальностям */
function TicketsMode({ tickets, waitlist }: { tickets: Ticket[]; waitlist: WaitlistEntry[] }) {
  const { formatTime, timezone } = useCalendarClock();
  const t = useTranslations("calendar");
  const router = useRouter();
  const doctors = Array.from(new Map(tickets.map((x) => [x.doctor, x.specialty])).entries());
  const scopes = Array.from(new Set([...tickets.map((x) => x.specialty), ...waitlist.map((w) => w.scope)]));
  const [form, setForm] = React.useState({ scope: scopes[0] ?? "", contactName: "", contactPhone: "" });
  const act = async (p: Promise<{ ok: boolean; error?: string }>) => { const r = await p; if (!r.ok) toast.error(r.error ?? ""); router.refresh(); };
  return (
    <div className="flex min-h-0 flex-1 border-t border-line max-lg:flex-col max-lg:overflow-y-auto">
      <div className="min-h-0 flex-1 overflow-auto p-4 max-lg:flex-none">
        <p className="mb-3 text-[13px] text-fg-muted">{t("polyclinicNote")}</p>
        <div className="grid grid-cols-1 gap-3 2xl:grid-cols-2">
          {doctors.map(([doctor, specialty]) => {
            const list = tickets.filter((x) => x.doctor === doctor);
            const open = list.filter((x) => x.status === "open").length;
            return (
              <section key={doctor} className="flex flex-col gap-2.5 rounded-[var(--radius-panel)] border border-line p-4">
                <header className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-[17px] font-bold leading-6 tracking-[-0.03em]">{doctor}</h2>
                    <p className="text-[13px] text-fg-muted">{specialty} · {new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, day: "numeric", month: "long" }).format(new Date(list[0]!.startsAt))}, {t("opensAt", { time: formatTime(list[0]!.opensAt) })}</p>
                  </div>
                  {open ? <Pill tone="success" look="solid">{t("ticketsOpen", { count: open })}</Pill> : <Pill tone="danger">{t("noTickets")}</Pill>}
                </header>
                <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {list.map((tk) => (
                    <li key={tk.id} className={cn("flex min-h-[58px] flex-col rounded-[var(--radius-ui)] border px-2.5 py-1.5 text-xs", tk.status === "open" ? "border-transparent bg-success-bg" : tk.status === "offered" ? "border-transparent bg-warning-bg" : "border-line")}>
                      <span className="font-mono text-[13px] font-semibold leading-[18px]">{formatTime(tk.startsAt)}</span>
                      <span className={cn("truncate", tk.status === "open" ? "text-success" : tk.status === "offered" ? "text-warning" : "text-fg-muted")}>{tk.status === "open" ? t("free") : tk.contactName}</span>
                      {(tk.status === "taken" || tk.status === "offered") && <button type="button" onClick={() => act(cancelTicket(tk.id))} className="w-fit text-xs font-semibold text-link hover:underline hover:underline-offset-2">{t("releaseTicket")}</button>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
      <aside aria-label={t("waitlist")} className="flex w-[360px] shrink-0 flex-col border-l border-line max-lg:w-full max-lg:border-l-0 max-lg:border-t">
        <h2 className="px-4 pt-4 font-display text-lg font-bold leading-[23px] tracking-[-0.03em]">{t("waitlist")}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
          {scopes.map((sc) => {
            const list = waitlist.filter((w) => w.scope === sc);
            return (
              <section key={sc} className="border-t border-line py-3 first:border-t-0">
                <div className="flex min-h-[30px] items-center justify-between gap-2">
                  <h3 className="min-w-0 truncate text-sm font-semibold">{sc} <span className="font-normal tabular-nums text-fg-muted">{list.length}</span></h3>
                  <Button size="sm" onClick={() => act(offerToNext(sc))} disabled={list.length === 0}>{t("offerNext")}</Button>
                </div>
                <ol className="flex flex-col">
                  {list.map((w) => (
                    <li key={w.id} className="flex min-h-9 items-center gap-2 text-[13px]">
                      <span className="w-5 shrink-0 tabular-nums text-fg-muted">{w.status === "offered" ? "→" : w.position}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{w.contactName}</span>
                        {w.status === "offered" && <span className="block text-xs text-warning">{t("offered", { time: formatTime(w.expiresAt!) })}</span>}
                      </span>
                      {w.status === "offered" && <>
                        <Button size="sm" variant="primary" onClick={() => act(resolveOffer(w.id, true))}>{t("accept")}</Button>
                        <Button size="sm" onClick={() => act(resolveOffer(w.id, false))}>{t("decline")}</Button>
                      </>}
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
        <form className="flex shrink-0 flex-col gap-2 border-t border-line px-4 py-3.5" onSubmit={(e) => { e.preventDefault(); void act(addToWaitlist(form)).then(() => setForm({ ...form, contactName: "", contactPhone: "" })); }}>
          <SectionTitle>{t("addWaitlist")}</SectionTitle>
          <Select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} aria-label={t("specialty")}>{scopes.map((s) => <option key={s}>{s}</option>)}</Select>
          <div className="grid grid-cols-2 gap-2">
            <Input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder={t("client")} aria-label={t("client")} />
            <Input type="tel" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="+996 …" aria-label={t("phone")} />
          </div>
          <Button variant="primary" className="justify-center" disabled={form.contactName.length < 2 || form.contactPhone.length < 6}>{t("addWaitlist")}</Button>
        </form>
      </aside>
    </div>
  );
}

"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Bot, Check, ChevronLeft, ChevronRight, Lock, Phone, Plus, Ticket as TicketIcon, UserPlus, UserX, X } from "lucide-react";
import { Button, CardAction, Checkbox, Field, Input, KanbanBoard, PageHeader, Pill, SectionTitle, Segmented, Select, Textarea, Tooltip, cn, toast, type KanbanColumn, type Tone } from "@all/ui";
import type { Appointment, Resource, Ticket, WaitlistEntry } from "@all/types";
import { addToWaitlist, cancelTicket, createAppointment, createCalendarResource, moveAppointment, updateAppointment, offerToNext, resolveOffer, setAppointmentStatus } from "@/lib/actions-1b";
import { useRealtime } from "@/lib/use-realtime";
import { reviewedBooking } from "@/lib/schedule-read";
import { formatPhone, formatTime as baseFormatTime } from "@/lib/format";

type StatusControls = {
  statusBusy: boolean;
  onStatus: (row: Appointment, status: Appointment["status"], notify?: boolean) => void;
};

type Data = {
  resources: Resource[];
  appointments: Appointment[];
  services: { id: string; name: string; durationMin: number }[];
  tickets: Ticket[];
  waitlist: WaitlistEntry[];
  hours?: unknown;
  branches: { id: string; name: string; hours?: unknown }[];
};

import { calendarClock } from "@/lib/calendar-clock";
const TimezoneContext = React.createContext("Asia/Bishkek");
function useCalendarClock() {
  const timezone = React.useContext(TimezoneContext);
  return React.useMemo(() => ({ ...calendarClock(timezone), formatTime: (iso: string) => baseFormatTime(iso, timezone) }), [timezone]);
}
const STEP = 15;
const subscribeHydration = () => () => {};
const isClient = () => true;
const isServer = () => false;
const ROW_PX = 14; // высота 15-минутного слота
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAYS_RU = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

// Цвет по услуге — из нейтральной палитры (design.md: без новых брендовых цветов), различимы яркостью и штриховкой
const SERVICE_SHADES = ["rgba(237,237,237,0.16)", "rgba(237,237,237,0.10)", "rgba(143,179,255,0.16)", "rgba(60,203,127,0.14)", "rgba(245,165,36,0.14)", "rgba(237,237,237,0.22)"];
const shadeFor = (id?: string) => SERVICE_SHADES[id ? Math.abs([...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 0)) % SERVICE_SHADES.length : 0]!;
const STATUS_TONE: Record<Appointment["status"], Tone> = { held: "warning", booked: "info", cancelled: "neutral", done: "success", no_show: "danger", blocked: "neutral" };

const clinicResource = (r: Resource | undefined) => !!r?.kind.startsWith("clinic_");

export function CalendarView({ data, timezone = "Asia/Bishkek", canManageResources = false, canEdit = false, legacyTickets = true, showClinic = false }: { data: Data; timezone?: string; canManageResources?: boolean; canEdit?: boolean; legacyTickets?: boolean; showClinic?: boolean }) {
  return <TimezoneContext.Provider value={timezone}><CalendarContent key={timezone} data={data} canManageResources={canManageResources} canEdit={canEdit} legacyTickets={legacyTickets} showClinic={showClinic} /></TimezoneContext.Provider>;
}

function CalendarContent({ data: initial, canManageResources, canEdit, legacyTickets, showClinic }: { data: Data; canManageResources: boolean; canEdit: boolean; legacyTickets: boolean; showClinic: boolean }) {
  const { dayStart, localDate, fromLocal, timezone } = useCalendarClock();
  const t = useTranslations("calendar");
  const router = useRouter();
  const hydrated = React.useSyncExternalStore(subscribeHydration, isClient, isServer);
  const [data, setData] = React.useState(() => ({ ...initial, appointments: initial.appointments.filter((a) => a.status !== "cancelled") }));
  React.useEffect(() => setData({ ...initial, appointments: initial.appointments.filter((a) => a.status !== "cancelled") }), [initial]);
  const [mode, setMode] = React.useState<"appointments" | "tickets">("appointments");
  const [view, setView] = React.useState<"day" | "week" | "month" | "board">("day");
  const [day, setDay] = React.useState(() => dayStart(Date.now()));
  const [branchFilter, setBranchFilter] = React.useState("");
  const [serviceFilter, setServiceFilter] = React.useState("");
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [selected, setSelected] = React.useState<Appointment | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [reviewId, setReviewId] = React.useState<string>();
  const [statusBusy, startStatus] = React.useTransition();
  const [draft, setDraft] = React.useState<{ resourceId: string; startsAt: number } | null>(null);
  const [resourceOpen, setResourceOpen] = React.useState(false);
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);

  useRealtime((e) => {
    if (e.type === "appointment.changed") {
      setData((d) => ({ ...d, appointments: [...d.appointments.filter((a) => a.id !== e.appointment.id), e.appointment].filter((a) => a.status !== "cancelled") }));
    }
    if (e.type === "waitlist.changed") router.refresh();
  }, () => {
    // A reopened stream starts at a new cursor. Restore the active grid
    // from its authorized server snapshot, not by replaying earlier events.
    if (window.location.pathname === "/app/calendar") router.refresh();
  });

  const resources = data.resources.filter((r) => !hidden.has(r.id) && (!branchFilter || r.branchId === branchFilter));
  const bookingResources = data.resources.filter((r) => !clinicResource(r));
  const bookable = resources.filter((r) => !clinicResource(r));
  const usable = new Set(resources.map((r) => r.id));
  const filtered = data.appointments.filter((a) => usable.has(a.resourceId) && (!serviceFilter || a.serviceId === serviceFilter));
  const wall = localDate(day);
  const shift = (days: number) => fromLocal(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + days));
  const shiftMonth = (months: number) => fromLocal(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + months, 1));
  const days = view !== "week" ? [day] : Array.from({ length: 7 }, (_, i) => shift(i - (wall.getUTCDay() + 6) % 7));
  const hours = [data.hours, ...data.branches.filter(b => resources.some(r => r.branchId === b.id)).map(b => b.hours)];
  const columns = days.flatMap((d) => resources.map((r) => ({ day: d, resource: r })));

  // Resolve all read-only details from the same row, including its resource.
  // Keep an already-open edit draft independent of the refreshed grid.
  const current = selected && data.appointments.find(row => row.id === selected.id);
  const details = !editing && !draft && !resourceOpen && current;
  const review = reviewId && <p role="alert" className="shrink-0 bg-danger-bg px-3 py-2 text-xs text-danger">{t("reviewChanged")}</p>;
  const onStatus: StatusControls["onStatus"] = (row, status, notify) => {
    if (statusBusy || !canEdit || !bookingResources.some(r => r.id === row.resourceId)) return;
    setReviewId(undefined);
    startStatus(async () => {
      const result = await setAppointmentStatus(row.id, status, reviewedBooking(row));
      if (!result.ok) {
        if ("error" in result) toast.error(result.error);
        else if (result.reason === "booking_changed") {
          setReviewId(row.id);
          router.refresh(); // Re-read the current grid, never repeat the decision.
        } else toast.error(t("reviewUnavailable"));
        return;
      }
      const updated = result.data!;
      setData(d => ({ ...d, appointments: d.appointments.map(x => x.id === updated.id ? updated : x).filter(x => x.status !== "cancelled") }));
      if (updated.status === "cancelled") setSelected(s => s?.id === updated.id ? null : s);
      if (notify) toast(t(`status.${updated.status}`));
    });
  };

  const onMove = async (a: Appointment, resourceId: string, startsAt: number) => {
    if (!canEdit || !bookingResources.some((r) => r.id === a.resourceId) || !bookingResources.some((r) => r.id === resourceId)) return;
    const r = await moveAppointment(a.id, { resourceId, startsAt: new Date(startsAt).toISOString() });
    if (!r.ok) { toast.error(r.error); return; }
    setData((d) => ({ ...d, appointments: d.appointments.map((x) => x.id === a.id ? r.data! : x) }));
    setSelected((selected) => selected?.id === a.id ? r.data! : selected);
    toast(t("moved"));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")}>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {legacyTickets && <Segmented label="Режим" value={mode} onChange={setMode} items={[{ value: "appointments", label: t("mode.appointments") }, { value: "tickets", label: t("mode.tickets"), icon: <TicketIcon /> }]} />}
        {showClinic && <Link href="/app/clinic" className="whitespace-nowrap rounded px-2 py-1 text-xs underline">Талоны поликлиники</Link>}
        {mode === "appointments" && <>
          <Segmented label="Масштаб" value={view} onChange={setView} items={[{ value: "day", label: t("day") }, { value: "week", label: t("week") }, { value: "month", label: "Месяц" }, { value: "board", label: t("board") }]} />
          {canManageResources && <Button size="sm" icon={<Plus />} onClick={() => { setSelected(null); setDraft(null); setResourceOpen(true); }}>{t("addResource")}</Button>}
          {!canEdit ? null : bookable.length === 0 ? (
            <Tooltip content={t(data.resources.length === 0 ? canManageResources ? "noResourcesOwner" : "noResources" : "selectResource")}>
              <span><Button size="sm" variant="primary" icon={<Plus />} disabled>{t("newAppt")}</Button></span>
            </Tooltip>
          ) : (
            <Button size="sm" variant="primary" icon={<Plus />} disabled={!hydrated} onClick={() => setDraft({ resourceId: bookable[0]!.id, startsAt: fromLocal(wall.getTime() + 10 * HOUR) })}>{t("newAppt")}</Button>
          )}
        </>}
        </div>
      </PageHeader>
      {mode === "tickets" ? <TicketsMode tickets={data.tickets} waitlist={data.waitlist} /> : (
        <div className="flex min-h-0 flex-1">
          {/* Слева: мини-календарь и ресурсы 220px */}
          <aside className="flex w-[220px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-line p-3 max-lg:hidden">
            <MiniCalendar day={day} onPick={setDay} appointments={data.appointments} />
            <div>
              <SectionTitle>{t("resources")}</SectionTitle>
              {data.resources.map((r) => (
                <label key={r.id} className="flex h-7 items-center gap-2 text-[13px]">
                  <Checkbox checked={!hidden.has(r.id)} onChange={() => setHidden((h) => { const n = new Set(h); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} />
                  <span className="flex-1 truncate">{r.name}</span>
                  <span className="text-[11px] tabular-nums text-fg-faint">{data.appointments.filter((a) => a.resourceId === r.id && dayStart(new Date(a.startsAt).getTime()) === day && a.status !== "blocked").length}</span>
                </label>
              ))}
            </div>
            <div className="text-[11px] leading-4 text-fg-faint">{t("dragHint")}. {t("legend")}.</div>
            <div className="flex flex-col gap-1.5">
              {data.services.slice(0, 6).map((s) => <span key={s.id} className="flex items-center gap-2 text-[11px] text-fg-muted"><span className="size-2.5 rounded-[3px]" style={{ background: shadeFor(s.id) }} />{s.name}</span>)}
            </div>
          </aside>

          {/* Центр: сетка ресурсов */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
              <Button size="icon-sm" variant="ghost" aria-label="Назад" disabled={!hydrated} onClick={() => setDay(view === "month" ? shiftMonth(-1) : shift(view === "week" ? -7 : -1))}><ChevronLeft /></Button>
              <Button size="sm" onClick={() => setDay(dayStart(Date.now()))}>{t("today")}</Button>
              <Button size="icon-sm" variant="ghost" aria-label="Вперёд" disabled={!hydrated} onClick={() => setDay(view === "month" ? shiftMonth(1) : shift(view === "week" ? 7 : 1))}><ChevronRight /></Button>
              <span className="text-[13px] font-medium">{new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" }).format(new Date(day))}</span>
            </div>
            <div className="flex flex-wrap gap-2 border-b border-line px-3 py-2 text-xs">
              <label className="min-w-0">Филиал календаря <select className="max-w-full" aria-label="Филиал календаря" value={branchFilter} onChange={(e)=>setBranchFilter(e.target.value)}><option value="">Все</option>{data.branches.map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
              <label className="min-w-0">Услуга календаря <select className="max-w-full" aria-label="Услуга календаря" value={serviceFilter} onChange={(e)=>setServiceFilter(e.target.value)}><option value="">Все</option>{data.services.map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            </div>
            {(!details || details.id !== reviewId) && review}
            {resources.length === 0 ? (
              <p className="p-6 text-sm text-fg-muted">{t(data.resources.length === 0 ? canManageResources ? "noResourcesOwner" : "noResources" : "selectResource")}</p>
            ) : view === "month" ? (
              <MonthView day={day} appointments={filtered} onPick={(next)=>{setDay(next);setView("day");}} />
            ) : view === "board" ? (
              <DayBoard day={day} now={now} appointments={filtered} resources={data.resources} selectedId={selected?.id} onOpen={setSelected} canEdit={canEdit}
                onStatus={onStatus} statusBusy={statusBusy} />
            ) : (
              <Grid columns={columns} selectedDay={day} hours={hours} appointments={filtered} occupancy={data.appointments} now={now} multiDay={view === "week"}
                onSelect={(a) => { setResourceOpen(false); setEditing(false); setSelected(a); }} onSlot={(resourceId, startsAt) => { if (!canEdit || !bookingResources.some((r) => r.id === resourceId)) return; setResourceOpen(false); setDraft({ resourceId, startsAt }); }} onMove={onMove} selectedId={selected?.id} canEdit={canEdit} />
            )}
          </div>

          {/* Справа: панель записи */}
          {(details || (editing && selected) || draft || resourceOpen) && (
            <aside className="flex w-[340px] shrink-0 flex-col border-l border-line max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full max-md:overflow-y-auto max-md:bg-app">
              {details && details.id === reviewId && review}
              {resourceOpen ? (
                <NewResource onClose={() => setResourceOpen(false)} onCreated={(resource) => { setData((d) => ({ ...d, resources: [...d.resources, resource] })); setResourceOpen(false); }} />
              ) : draft ? (
                <NewAppointment key={`${draft.resourceId}_${draft.startsAt}`} draft={draft} resources={bookingResources} services={data.services} onClose={() => setDraft(null)}
                  onCreated={(a) => { setData((d) => ({ ...d, appointments: [...d.appointments.filter((x) => x.id !== a.id), a] })); setDraft(null); setSelected(a); }} />
              ) : selected && editing ? (
                <NewAppointment key={`edit_${selected.id}`} draft={{ resourceId: selected.resourceId, startsAt: Date.parse(selected.startsAt) }} existing={selected} resources={bookingResources} services={data.services} onClose={() => setEditing(false)}
                  onCreated={(a) => { setData((d) => ({ ...d, appointments: d.appointments.map((x) => x.id === a.id ? a : x) })); setSelected(a); setEditing(false); }} />
              ) : details ? (
                <AppointmentPanel key={details.id} a={details} resource={data.resources.find(r => r.id === details.resourceId)}
                  onClose={() => { setSelected(null); setReviewId(undefined); }} canEdit={canEdit && bookingResources.some(r => r.id === details.resourceId)}
                  onEdit={() => { setSelected(details); setEditing(true); }} onStatus={onStatus} statusBusy={statusBusy} />
              ) : null}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}


const weekdayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const minutesAt = (wall: Date) => wall.getUTCHours() * 60 + wall.getUTCMinutes();
const timeLabel = (minutes: number) => String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");

// These bounds describe the drawing only. Actual availability, breaks, exceptions
// and permission to book stay with the server. Keep the usual office grid as a
// minimum, but never clip an existing appointment after a schedule has changed.
function visibleHours(dayKeys: Set<number>, hours: unknown[], appointments: Appointment[], clock: ReturnType<typeof calendarClock>) {
  let first = 8 * 60;
  let last = 21 * 60;
  const parse = (raw: unknown) => {
    const match = typeof raw === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw);
    return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  };
  for (const day of dayKeys) {
    const key = weekdayKeys[clock.localDate(day).getUTCDay()]!;
    for (const source of hours) {
      if (!source || typeof source !== "object") continue;
      const windows = (source as Record<string, unknown>)[key];
      if (!Array.isArray(windows)) continue;
      for (const span of windows) {
        const start = parse(Array.isArray(span) ? span[0] : span?.start);
        const end = parse(Array.isArray(span) ? span[1] : span?.end);
        if (start < end) { first = Math.min(first, start); last = Math.max(last, end); }
      }
    }
  }
  for (const item of appointments) {
    const start = Date.parse(item.startsAt), end = Date.parse(item.endsAt);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const day = clock.dayStart(start);
    if (!dayKeys.has(day)) continue;
    const minute = minutesAt(clock.localDate(start));
    first = Math.min(first, minute);
    last = Math.max(last, minute + STEP, clock.dayStart(end) === day ? minutesAt(clock.localDate(end)) : 24 * 60);
  }
  return { first: Math.floor(first / 60) * 60, last: Math.min(24, Math.ceil(last / 60)) * 60 };
}

function Grid({ columns, selectedDay, hours, appointments, occupancy, now, multiDay, onSelect, onSlot, onMove, selectedId, canEdit }: {
  selectedDay: number; hours: unknown[];
  columns: { day: number; resource: Resource }[]; appointments: Appointment[]; occupancy: Appointment[]; now: number; multiDay: boolean; selectedId?: string; canEdit: boolean;
  onSelect: (a: Appointment) => void; onSlot: (resourceId: string, startsAt: number) => void; onMove: (a: Appointment, resourceId: string, startsAt: number) => void;
}) {
  const clock = useCalendarClock();
  const { dayStart, localDate, fromLocal, formatTime } = clock;
  const t = useTranslations("calendar");
  const dayKeys = new Set(columns.map(c => c.day));
  const { first, last } = visibleHours(dayKeys, hours, appointments, clock);
  const slots = (last - first) / STEP;
  const rowAt = (instant: number) => (minutesAt(localDate(instant)) - first) / STEP * ROW_PX;
  // Resolve each wall time once per date, not once per resource. A missing
  // spring-forward quarter is not a valid click or drop destination.
  const times = new Map<number, (number | null)[]>();
  for (const day of dayKeys) {
    const midnight = localDate(day);
    midnight.setUTCHours(0, 0, 0, 0);
    times.set(day, Array.from({ length: slots }, (_, i) => {
      const wall = midnight.getTime() + (first + i * STEP) * MIN;
      const instant = fromLocal(wall);
      return localDate(instant).getTime() === wall ? instant : null;
    }));
  }
  const [drag, setDrag] = React.useState<{ id: string; resourceId: string; day: number; slot: number } | null>(null);
  const scroller = React.useRef<HTMLDivElement>(null);
  const colW = multiDay ? 120 : 180;
  const selectedColumn = columns.findIndex(c => c.day === selectedDay);
  React.useEffect(() => {
    const current = Date.now();
    const offset = dayStart(current) === selectedDay ? minutesAt(localDate(current)) - first - 60 : 0;
    scroller.current?.scrollTo({ top: Math.max(0, offset / STEP * ROW_PX), left: Math.max(0, selectedColumn) * colW });
  }, [selectedDay, selectedColumn, first, colW, dayStart, localDate]);

  return (
    <div ref={scroller} className="relative min-h-0 flex-1 scroll-pl-12 scroll-pt-10 overflow-auto">
      <div className="grid" style={{ gridTemplateColumns: `48px repeat(${columns.length}, minmax(${colW}px, 1fr))` }}>
        {/* Шапка ресурсов */}
        <div className="sticky left-0 top-0 z-20 h-10 border-b border-r border-line bg-subtle" />
        {columns.map((c) => (
          <div key={`${c.day}_${c.resource.id}`} className="sticky top-0 z-10 flex h-10 flex-col justify-center border-b border-r border-line bg-subtle px-2">
            <span className="truncate text-[13px] font-medium">{c.resource.name}</span>
            {multiDay && <span className="text-[10px] text-fg-muted">{DAYS_RU[localDate(c.day).getUTCDay()]} {localDate(c.day).getUTCDate()}</span>}
          </div>
        ))}
        {/* Шкала времени */}
        <div className="sticky left-0 z-10 border-r border-line bg-app">
          {Array.from({ length: (last - first) / 60 }, (_, i) => (
            <div key={i} className="relative border-b border-line text-right" style={{ height: ROW_PX * 4 }}>
              <span className={cn("absolute right-1.5 text-[10px] tabular-nums text-fg-faint", i ? "-top-2" : "top-0")}>{timeLabel(first + i * 60)}</span>
            </div>
          ))}
        </div>
        {columns.map((c) => {
          const colAppts = appointments.filter((a) => a.resourceId === c.resource.id && dayStart(new Date(a.startsAt).getTime()) === c.day);
          const nowOffset = dayStart(now) === c.day ? rowAt(now) : -1;
          const starts = times.get(c.day)!;
          return (
            <div key={`${c.day}_${c.resource.id}`} className="relative border-r border-line" style={{ height: slots * ROW_PX }}
              onDragOver={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); const slot = Math.max(0, Math.min(slots - 1, Math.floor((e.clientY - r.top) / ROW_PX))); setDrag((d) => d && { ...d, resourceId: c.resource.id, day: c.day, slot }); }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/appt");
                const a = appointments.find((x) => x.id === id);
                const r = e.currentTarget.getBoundingClientRect();
                const grab = Number(e.dataTransfer.getData("text/offset") || 0);
                const slot = Math.max(0, Math.floor((e.clientY - r.top - grab) / ROW_PX));
                setDrag(null);
                const instant = starts[slot];
                if (a && instant != null) onMove(a, c.resource.id, instant);
              }}>
              {/* Слоты: свободные подсвечиваются при наведении, клик — новая запись */}
              {Array.from({ length: slots }, (_, s) => {
                const tStart = starts[s];
                if (tStart == null) return <div key={s} className="bg-subtle" style={{ height: ROW_PX }} />;
                const busy = occupancy.some((a) => a.resourceId === c.resource.id && new Date(a.startsAt).getTime() < tStart + STEP * MIN && new Date(a.endsAt).getTime() > tStart);
                const past = tStart + STEP * MIN < now;
                return (
                  <button key={s} type="button" disabled={!canEdit || clinicResource(c.resource) || busy || past} aria-label={`${c.resource.name} ${timeLabel(first + s * STEP)}`}
                    onClick={() => onSlot(c.resource.id, tStart)}
                    className={cn("block w-full", s % 4 === 3 ? "border-b border-line" : "border-b border-line/40", !busy && !past && "hover:bg-success-bg", past && "bg-[repeating-linear-gradient(135deg,transparent,transparent_4px,var(--bg-hover)_4px,var(--bg-hover)_5px)]")}
                    style={{ height: ROW_PX }} />
                );
              })}
              {drag && drag.resourceId === c.resource.id && drag.day === c.day && (
                <div className="pointer-events-none absolute inset-x-1 rounded-[6px] border border-dashed border-fg-muted" style={{ top: drag.slot * ROW_PX, height: 4 * ROW_PX }} />
              )}
              {nowOffset >= 0 && nowOffset < slots * ROW_PX && <div className="pointer-events-none absolute inset-x-0 z-[5] h-px bg-danger" style={{ top: nowOffset }}><span className="absolute -left-1 -top-1 size-2 rounded-full bg-danger" /></div>}
              {colAppts.map((a) => {
                const top = rowAt(Date.parse(a.startsAt));
                const end = Date.parse(a.endsAt);
                const bottom = dayStart(end) === c.day ? rowAt(end) : slots * ROW_PX;
                const h = Math.min(slots * ROW_PX - top, Math.max(ROW_PX * 2, bottom - top - 2));
                const blocked = a.status === "blocked";
                return (
                  <button key={a.id} type="button" draggable={canEdit && !clinicResource(c.resource) && !blocked && ["held", "booked"].includes(a.status)}
                    onDragStart={(e) => { e.dataTransfer.setData("text/appt", a.id); e.dataTransfer.setData("text/offset", String(e.clientY - e.currentTarget.getBoundingClientRect().top)); setDrag({ id: a.id, resourceId: c.resource.id, day: c.day, slot: 0 }); }}
                    onDragEnd={() => setDrag(null)}
                    onClick={() => onSelect(a)}
                    className={cn("absolute inset-x-1 z-[6] flex flex-col overflow-hidden rounded-[6px] border px-1.5 py-0.5 text-left text-[11px] leading-[14px]",
                      blocked ? "border-line bg-[repeating-linear-gradient(135deg,var(--bg-subtle),var(--bg-subtle)_5px,var(--bg-active)_5px,var(--bg-active)_10px)] text-fg-muted" : "border-line-strong text-fg",
                      a.status === "done" && "opacity-60", a.status === "no_show" && "line-through opacity-60", selectedId === a.id && "ring-1 ring-fg")}
                    style={{ top, height: h, background: blocked ? undefined : shadeFor(a.serviceId) }}>
                    <span className="flex items-center gap-1 font-medium">
                      <span className="tabular-nums">{formatTime(a.startsAt)}</span>
                      {blocked ? <><Lock className="size-3" />{a.note ?? t("blocked")}</> : <span className="truncate">{a.serviceName}</span>}
                      {a.createdByAi && <Bot className="ml-auto size-3 shrink-0 text-fg-secondary" aria-label={t("createdByAi")} />}
                    </span>
                    {!blocked && <span className="truncate text-fg-muted">{a.contactName}</span>}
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

function MonthView({ day, appointments, onPick }: { day: number; appointments: Appointment[]; onPick: (d:number)=>void; }) {
  const { localDate, fromLocal, dayStart } = useCalendarClock();
  const current = localDate(day);
  const y=current.getUTCFullYear(), m=current.getUTCMonth();
  const first = new Date(Date.UTC(y,m,1));
  const pad=(first.getUTCDay()+6)%7;
  const size=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  return <div className="grid grid-cols-7 gap-1 overflow-auto p-3" aria-label="Календарь на месяц">
    {["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(d=><div key={d} className="text-xs text-fg-muted">{d}</div>)}
    {Array.from({length:pad},(_,i)=><span key={"empty"+i} />)}
    {Array.from({length:size},(_,i)=>{
      const n=i+1;
      const t=fromLocal(Date.UTC(y,m,n));
      const items=appointments.filter(a=>dayStart(Date.parse(a.startsAt))===t);
      return <button key={n} type="button" className="min-h-12 rounded border border-line bg-subtle p-1 text-left text-xs hover:bg-input" onClick={()=>onPick(t)}>
        <strong>{n}</strong>{!!items.length && <div className="text-fg-muted"><span className="max-sm:sr-only">Записей: </span>{items.length}</div>}
      </button>;
    })}
  </div>;
}

type DayCol = "upcoming" | "soon" | "done" | "no_show";

/** Доска дня для ресепшена: кто скоро придёт, кто пришёл, кто не пришёл — отметка одним кликом или перетаскиванием */
function DayBoard({ day, now, appointments, resources, selectedId, onOpen, onStatus, statusBusy, canEdit }: StatusControls & { day: number; now: number; appointments: Appointment[]; resources: Resource[]; selectedId?: string; onOpen: (a: Appointment) => void; canEdit: boolean }) {
  const { dayStart, formatTime } = useCalendarClock();
  const t = useTranslations("calendar");
  const items = appointments.filter((a) => dayStart(new Date(a.startsAt).getTime()) === day && a.status !== "blocked" && a.status !== "cancelled")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const colOf = (a: Appointment): DayCol =>
    a.status === "done" ? "done" : a.status === "no_show" ? "no_show" : new Date(a.startsAt).getTime() - now <= 30 * MIN ? "soon" : "upcoming";
  const columns: KanbanColumn<DayCol>[] = [
    { key: "upcoming", label: t("boardCols.upcoming"), tone: "neutral", hint: t("boardHints.upcoming") },
    { key: "soon", label: t("boardCols.soon"), tone: "warning", hint: t("boardHints.soon") },
    { key: "done", label: t("boardCols.done"), tone: "success" },
    { key: "no_show", label: t("boardCols.no_show"), tone: "danger", hint: t("boardHints.no_show") },
  ];
  const set = (a: Appointment, status: Appointment["status"]) => onStatus(a, status, true);
  return (
    <KanbanBoard columns={columns} items={items} getId={(a) => a.id} getColumn={colOf} activeId={selectedId} onOpen={onOpen} storageKey="calendar:board"
      isUrgent={(a) => a.status === "booked" && new Date(a.startsAt).getTime() < now - 10 * MIN}
      onMove={(a, to) => { if (canEdit && a.status === "booked") void set(a, to === "done" ? "done" : to === "no_show" ? "no_show" : "booked"); }}
      renderCard={(a) => {
        const late = a.status === "booked" && new Date(a.startsAt).getTime() < now - 10 * MIN;
        return (
          <>
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="font-medium tabular-nums text-fg">{formatTime(a.startsAt)}</span>
              <span className="truncate text-fg-faint">{resources.find((r) => r.id === a.resourceId)?.name}</span>
              {late && <span className="ml-auto text-danger">{t("late")}</span>}
              {a.createdByAi && !late && <Bot className="ml-auto size-3 text-fg-muted" aria-label={t("createdByAi")} />}
            </div>
            <p className="mt-0.5 truncate text-[13px]">{a.serviceName}</p>
            <p className="truncate text-xs text-fg-muted">{a.contactName}</p>
            {canEdit && !clinicResource(resources.find((item) => item.id === a.resourceId)) && a.status === "booked" && (
              <fieldset disabled={statusBusy} className="mt-1.5 flex flex-wrap gap-1">
                <CardAction primary onClick={() => set(a, "done")}><Check />{t("markDone")}</CardAction>
                <CardAction onClick={() => set(a, "no_show")}><UserX />{t("markNoShow")}</CardAction>
                {a.contactPhone && <CardAction onClick={() => { window.location.href = `tel:${a.contactPhone}`; }}><Phone /></CardAction>}
              </fieldset>
            )}
          </>
        );
      }} />
  );
}

function MiniCalendar({ day, onPick, appointments }: { day: number; onPick: (d: number) => void; appointments: Appointment[] }) {
  const { dayStart, localDate, fromLocal } = useCalendarClock();
  const [month, setMonth] = React.useState(() => { const d = localDate(day); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); });
  const m = new Date(month);
  const firstDow = (m.getUTCDay() + 6) % 7;
  const daysIn = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
  const today = dayStart(Date.now());
  const busy = new Set(appointments.filter((a) => a.status !== "blocked").map((a) => dayStart(new Date(a.startsAt).getTime())));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <button aria-label="Предыдущий месяц" onClick={() => setMonth(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 1, 1))} className="inline-flex size-6 items-center justify-center rounded-full hover:bg-hover"><ChevronLeft className="size-3.5" /></button>
        <span className="text-xs font-medium capitalize">{new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" }).format(m)}</span>
        <button aria-label="Следующий месяц" onClick={() => setMonth(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))} className="inline-flex size-6 items-center justify-center rounded-full hover:bg-hover"><ChevronRight className="size-3.5" /></button>
      </div>
      <div className="grid grid-cols-7 gap-px text-center text-[10px] text-fg-faint">{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-px">
        {Array.from({ length: firstDow }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: daysIn }, (_, i) => {
          const d = fromLocal(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), i + 1));
          return (
            <button key={i} onClick={() => onPick(d)} className={cn("relative h-7 rounded-md text-xs tabular-nums", d === day ? "bg-accent text-accent-fg" : "hover:bg-hover", d === today && d !== day && "font-semibold text-fg underline")}>
              {i + 1}{busy.has(d) && d !== day && <span className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-fg-muted" />}
            </button>
          );
        })}
      </div>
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
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-3">
        <h2 className="text-[13px] font-medium">{t("addResource")}</h2>
        <button type="button" onClick={onClose} aria-label={tc("close")} className="inline-flex size-7 items-center justify-center rounded-full text-fg-muted hover:bg-hover"><X className="size-4" /></button>
      </div>
      <form className="flex flex-col gap-3 p-3" onSubmit={(e) => { e.preventDefault(); start(async () => {
        const result = await createCalendarResource({ name, kind });
        if (!result.ok) { setError(result.error); return; }
        toast.success(t("resourceCreated"));
        onCreated(result.data!);
      }); }}>
        <Field label={t("resourceName")} htmlFor="calendar-resource-name"><Input id="calendar-resource-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required /></Field>
        <Field label={t("resourceKind")} htmlFor="calendar-resource-kind"><Select id="calendar-resource-kind" value={kind} onChange={(e) => setKind(e.target.value as Resource["kind"])}>
          {(["staff", "room", "equipment"] as const).map((value) => <option key={value} value={value}>{t(`resourceKinds.${value}`)}</option>)}
        </Select></Field>
        {error && <p className="rounded-[10px] bg-danger-bg px-3 py-2 text-xs text-danger" role="alert">{error}</p>}
        <Button variant="primary" loading={pending} disabled={name.trim().length < 2}>{tc("create")}</Button>
      </form>
    </div>
  );
}

function NewAppointment({ draft, existing, resources, services, onClose, onCreated }: { draft: { resourceId: string; startsAt: number }; existing?: Appointment; resources: Resource[]; services: Data["services"]; onClose: () => void; onCreated: (a: Appointment) => void }) {
  const { localDate, fromLocal } = useCalendarClock();
  const t = useTranslations("calendar");
  const tc = useTranslations("common");
  const [block, setBlock] = React.useState(existing?.status === "blocked");
  const [resourceId, setResourceId] = React.useState(draft.resourceId);
  const [serviceId, setServiceId] = React.useState(existing?.serviceId ?? services[0]?.id ?? "");
  const [date, setDate] = React.useState(() => localDate(draft.startsAt).toISOString().slice(0, 10));
  const [time, setTime] = React.useState(() => { const d = localDate(draft.startsAt); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; });
  const [duration, setDuration] = React.useState(existing ? (Date.parse(existing.endsAt) - Date.parse(existing.startsAt)) / MIN : services[0]?.durationMin ?? 60);
  const [name, setName] = React.useState(existing?.contactName ?? "");
  const [phone, setPhone] = React.useState(existing?.contactPhone ?? "");
  const [note, setNote] = React.useState(existing?.note ?? "");
  const [error, setError] = React.useState<string>();
  const [pending, start] = React.useTransition();
  const submit = () => start(async () => {
    setError(undefined);
    if (!block && !/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s()\-]/g, ""))) {
      setError("Телефон должен быть в международном формате, например +996555123456.");
      return;
    }
    const [year, month, day] = date.split("-").map(Number);
    const [h, mm] = time.split(":").map(Number);
    const wall = Date.UTC(year!, month! - 1, day!, h!, mm!);
    const startsAt = fromLocal(wall);
    if (!Number.isFinite(startsAt) || localDate(startsAt).getTime() !== wall || startsAt <= Date.now()) {
      setError("Укажите существующие будущие дату и время в часовом поясе компании.");
      return;
    }
    const input = { resourceId, serviceId: block ? undefined : serviceId, startsAt: new Date(startsAt).toISOString(), durationMin: duration, contactName: name.trim(), contactPhone: phone.trim(), note, block };
    const r = existing ? await updateAppointment(existing.id, input) : await createAppointment(input);
    if (!r.ok) { setError(r.error); return; }
    toast.success(t(existing ? "updated" : "created"));
    onCreated(r.data!);
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-3">
        <h2 className="text-[13px] font-medium">{existing ? t("edit") : block ? t("block") : t("newAppt")}</h2>
        <button onClick={onClose} aria-label={tc("close")} className="inline-flex size-7 items-center justify-center rounded-full text-fg-muted hover:bg-hover"><X className="size-4" /></button>
      </div>
      <form aria-label={existing ? t("edit") : t("newAppt")} onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {!existing && <Segmented label="Тип" value={block ? "block" : "appt"} onChange={(v) => setBlock(v === "block")} items={[{ value: "appt", label: t("newAppt") }, { value: "block", label: t("block") }]} />}
        <Field label={t("staff")}><Select value={resourceId} onChange={(e) => setResourceId(e.target.value)}>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
        {!block && <Field label={t("service")}><Select required value={serviceId} onChange={(e) => { setServiceId(e.target.value); setDuration(services.find((s) => s.id === e.target.value)?.durationMin ?? 60); }}>{!serviceId && <option value="">Выберите услугу</option>}{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>}
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("date")}><Input aria-label={t("date")} type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={t("start")}><Input aria-label={t("start")} type="time" required step={900} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        </div>
        <Field label={t("duration")}><Input type="number" required min={15} max={720} step={15} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></Field>
        {!block && <>
          <Field label={t("client")}><Input aria-label={t("client")} required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t("phone")}><Input aria-label={t("phone")} required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 555 123 456" /></Field>
        </>}
        <Field label={t("note")}><Textarea aria-label={t("note")} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={block ? "Обед, выходной, ремонт подъёмника" : ""} /></Field>
        {error && <p className="rounded-[10px] bg-danger-bg px-3 py-2 text-xs text-danger" role="alert">{error}</p>}
        <p className="text-xs text-fg-muted">{t("awaitingNote")}</p>
        <Button variant="primary" loading={pending} disabled={pending || (!block && !serviceId)} className="mt-auto justify-center">{existing ? t("save") : tc("create")}</Button>
      </form>
    </div>
  );
}

function AppointmentPanel({ a, resource, onClose, onStatus, statusBusy, onEdit, canEdit }: StatusControls & { a: Appointment; resource?: Resource; onClose: () => void; onEdit: () => void; canEdit: boolean }) {
  const { formatTime, timezone } = useCalendarClock();
  const t = useTranslations("calendar");
  const tc = useTranslations("common");
  const set = (status: Appointment["status"]) => onStatus(a, status);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-3">
        <h2 className="truncate text-[13px] font-medium">{a.status === "blocked" ? t("blocked") : a.serviceName}</h2>
        <button onClick={onClose} aria-label={tc("close")} className="inline-flex size-7 items-center justify-center rounded-full text-fg-muted hover:bg-hover"><X className="size-4" /></button>
      </div>
      <fieldset disabled={statusBusy} className="flex min-w-0 flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={STATUS_TONE[a.status]}>{t(`status.${a.status}`)}</Pill>
          {a.createdByAi && <Pill tone="neutral"><Bot className="mr-0.5 inline size-3" />{t("createdByAi")}</Pill>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <dt className="text-xs text-fg-muted">{t("staff")}</dt><dd>{resource?.name}</dd>
          <dt className="text-xs text-fg-muted">{t("start")}</dt><dd className="tabular-nums">{new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(a.startsAt))} – {formatTime(a.endsAt)}</dd>
          {a.contactName && <><dt className="text-xs text-fg-muted">{t("client")}</dt><dd>{a.contactName}</dd></>}
          {a.contactPhone && <><dt className="text-xs text-fg-muted">{t("phone")}</dt><dd><a href={`tel:${a.contactPhone}`} className="tabular-nums hover:underline">{formatPhone(a.contactPhone)}</a></dd></>}
          {a.note && <><dt className="text-xs text-fg-muted">{t("note")}</dt><dd>{a.note}</dd></>}
        </dl>
        {canEdit && ["held", "booked"].includes(a.status) && <Button size="sm" onClick={onEdit}>{t("edit")}</Button>}
        {canEdit && a.status === "held" && <Button size="sm" variant="primary" onClick={() => set("booked")}>{t("confirm")}</Button>}
        {canEdit && a.status === "booked" && (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => set("done")}>{t("markDone")}</Button>
            <Button size="sm" onClick={() => set("no_show")}>{t("markNoShow")}</Button>
            <Button size="sm" variant="danger" onClick={() => set("cancelled")}>{t("cancel")}</Button>
          </div>
        )}
        {canEdit && a.status === "held" && <Button size="sm" variant="danger" onClick={() => set("cancelled")}>{t("cancel")}</Button>}
        {canEdit && a.status === "blocked" && <Button size="sm" variant="danger" className="w-fit" onClick={() => set("cancelled")}>Снять блокировку</Button>}
        {canEdit && <p className="text-[11px] text-fg-faint">{t("dragHint")}</p>}
      </fieldset>
    </div>
  );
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
    <div className="flex min-h-0 flex-1 max-lg:flex-col">
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <p className="mb-3 text-xs text-fg-muted">{t("polyclinicNote")}</p>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {doctors.map(([doctor, specialty]) => {
            const list = tickets.filter((x) => x.doctor === doctor);
            const open = list.filter((x) => x.status === "open").length;
            return (
              <section key={doctor} className="rounded-[12px] border border-line bg-bg">
                <header className="flex h-10 items-center gap-2 border-b border-line px-3">
                  <span className="text-[13px] font-medium">{doctor}</span><span className="text-xs text-fg-muted">{specialty}</span>
                  <span className="ml-auto">{open ? <Pill tone="success">{t("ticketsOpen", { count: open })}</Pill> : <Pill tone="danger">{t("noTickets")}</Pill>}</span>
                </header>
                <div className="px-3 pt-2 text-[11px] text-fg-faint">{t("opensAt", { time: formatTime(list[0]!.opensAt) })} · {new Intl.DateTimeFormat("ru-RU", { timeZone: timezone, day: "numeric", month: "short" }).format(new Date(list[0]!.startsAt))}</div>
                <ul className="grid grid-cols-2 gap-1.5 p-3 sm:grid-cols-4">
                  {list.map((tk) => (
                    <li key={tk.id} className={cn("flex flex-col rounded-[8px] border px-2 py-1 text-xs", tk.status === "open" ? "border-success/40 bg-success-bg" : tk.status === "offered" ? "border-warning/40 bg-warning-bg" : "border-line")}>
                      <span className="font-medium tabular-nums">{formatTime(tk.startsAt)}</span>
                      <span className="truncate text-[11px] text-fg-muted">{tk.status === "open" ? t("free") : tk.contactName}</span>
                      {(tk.status === "taken" || tk.status === "offered") && <button onClick={() => act(cancelTicket(tk.id))} className="mt-0.5 w-fit text-[10px] text-fg-faint underline hover:text-fg">{t("releaseTicket")}</button>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
      <aside className="flex w-[360px] shrink-0 flex-col border-l border-line max-lg:w-full max-lg:border-l-0 max-lg:border-t">
        <div className="flex h-11 shrink-0 items-center border-b border-line px-3 text-[13px] font-medium">{t("waitlist")}</div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {scopes.map((sc) => {
            const list = waitlist.filter((w) => w.scope === sc);
            return (
              <section key={sc} className="border-b border-line px-3 py-2">
                <SectionTitle aside={<Button size="sm" variant="ghost" onClick={() => act(offerToNext(sc))}>{t("offerNext")}</Button>}>{sc} · {list.length}</SectionTitle>
                <ol className="flex flex-col">
                  {list.length === 0 && <li className="text-xs text-fg-faint">—</li>}
                  {list.map((w) => (
                    <li key={w.id} className="flex min-h-8 items-center gap-2 text-[13px]">
                      <span className="w-5 text-xs tabular-nums text-fg-faint">{w.status === "offered" ? "→" : w.position}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate">{w.contactName}</span>
                        {w.status === "offered" && <span className="block text-[11px] text-warning">{t("offered", { time: formatTime(w.expiresAt!) })}</span>}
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
        <form className="flex shrink-0 flex-col gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void act(addToWaitlist(form)).then(() => setForm({ ...form, contactName: "", contactPhone: "" })); }}>
          <SectionTitle>{t("addWaitlist")}</SectionTitle>
          <Select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} aria-label={t("specialty")}>{scopes.map((s) => <option key={s}>{s}</option>)}</Select>
          <div className="grid grid-cols-2 gap-2">
            <Input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder={t("client")} />
            <Input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="+996 …" />
          </div>
          <Button variant="primary" icon={<UserPlus />} disabled={form.contactName.length < 2 || form.contactPhone.length < 6}>{t("addWaitlist")}</Button>
        </form>
      </aside>
    </div>
  );
}

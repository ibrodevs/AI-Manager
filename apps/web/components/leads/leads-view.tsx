"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Columns3, Download, Phone, Plus, Rows3 } from "lucide-react";
import {
  Avatar, BulkBar, Button, CardAction, KanbanBoard, type KanbanColumn, DataTable, Dash, EmptyState, FilterBar, Menu, MenuContent, MenuItem, MenuTrigger, PageHeader, Pill, Segmented, SplitView, Tag, TimeText, Tooltip, buttonClass, cn, toast,
  type ColumnDef, type FilterDef, type SavedView,
} from "@all/ui";
import type { Lead, LeadStatus, MemberRole } from "@all/types";
import { bulkUpdateLeads, updateLead } from "@/lib/actions";
import { useRealtime } from "@/lib/use-realtime";
import { densityLabels, matchSearch, useListState } from "@/lib/use-list-state";
import { useHotkey } from "@/lib/use-hotkeys";
import { useBoardLabels } from "@/lib/use-board-labels";
import { formatPhone } from "@/lib/format";
import { useFormat } from "@/lib/use-format";
import { LeadCard } from "./lead-card";
import { LeadStatusPill, STATUS_LOOK, STATUSES } from "./lead-status";
import { CreateLeadSheet } from "./create-lead-sheet";
import { useSla, type Sla } from "./use-sla";

export interface MemberLite { userId: string; name: string }

/** Срок: вышел, а заявку никто не взял — заливкой; всё остальное серым */
function SlaMark({ sla }: { sla: Sla }) {
  const t = useTranslations("leads");
  const { formatSpan } = useFormat();
  const time = formatSpan(sla.ms);
  const title = t(`sla.${sla.kind}`, { time });
  return sla.kind === "late"
    ? <Tooltip content={title}><span className="inline-flex"><Pill tone="danger" look="solid" className="h-[18px] px-2 font-semibold tabular-nums">−<TimeText>{time}</TimeText></Pill></span></Tooltip>
    : <Tooltip content={title}><span className="whitespace-nowrap text-xs tabular-nums text-fg-muted"><TimeText>{time}</TimeText></span></Tooltip>;
}

export function LeadsView({ leads: initialLeads, members, me, role, canBook, initial }: { leads: Lead[]; members: MemberLite[]; me: string; role: MemberRole; canBook: boolean; initial: { view?: string; open?: string; status?: string; create?: string } }) {
  const t = useTranslations("leads");
  const tc = useTranslations("common");
  const te = useTranslations("enums");
  const { formatDateTime, relativeTime } = useFormat();
  const router = useRouter();
  const [leads, setLeads] = React.useState(initialLeads);
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());
  const [mode, setMode] = React.useState<"table" | "kanban">("kanban");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const canEdit = role === "owner" || role === "admin";
  const [createOpen, setCreateOpen] = React.useState(canEdit && initial.create === "1");
  const sla = useSla();

  React.useEffect(() => setLeads(initialLeads), [initialLeads]);
  React.useEffect(() => { try { const m = localStorage.getItem("leads:mode"); if (m === "kanban" || m === "table") setMode(m); } catch { /* ignore */ } }, []);
  const changeMode = (m: "table" | "kanban") => { setMode(m); try { localStorage.setItem("leads:mode", m); } catch { /* ignore */ } };

  // Новая заявка появляется у всех операторов ≤ 3 с
  useRealtime((e) => {
    if (e.type === "lead.created") {
      if (role === "staff" && e.lead.assigneeId !== me) return;
      setLeads((list) => (list.some((l) => l.id === e.lead.id) ? list : [e.lead, ...list]));
      setFresh((s) => new Set(s).add(e.lead.id));
      setTimeout(() => setFresh((s) => { const n = new Set(s); n.delete(e.lead.id); return n; }), 3000);
    }
    if (e.type === "lead.updated") setLeads((list) => list.filter((l) => l.id !== e.lead.id || role !== "staff" || e.lead.assigneeId === me).map((l) => (l.id === e.lead.id ? e.lead : l)));
  });
  useHotkey("c", (e) => { if (canEdit) { e.preventDefault(); setCreateOpen(true); } });

  const views: SavedView[] = [
    { id: "all", label: t("views.all"), filters: {} },
    { id: "mine", label: t("views.mine"), filters: { assignee: [me] } },
    { id: "new", label: t("views.new"), filters: { status: ["new"], assignee: ["none"] } },
    { id: "overdue", label: t("views.overdue"), filters: { overdue: ["yes"] } },
    { id: "complaints", label: t("views.complaints"), filters: { tag: ["complaint"] } },
  ];
  const ls = useListState("leads", views, { view: initial.view ?? (initial.status === "new" ? "new" : undefined), open: initial.open });

  const defs: FilterDef[] = [
    { key: "status", label: t("filters.status"), options: STATUSES.map((s) => ({ value: s, label: te(`leadStatus.${s}`) })) },
    { key: "type", label: t("filters.type"), options: (["booking", "consultation", "order", "complaint", "reschedule", "callback", "other"] as const).map((s) => ({ value: s, label: te(`leadType.${s}`) })) },
    { key: "source", label: t("filters.source"), options: (["call", "chat", "manual"] as const).map((s) => ({ value: s, label: te(`leadSource.${s}`) })) },
    { key: "assignee", label: t("filters.assignee"), options: [{ value: "none", label: t("unassigned") }, ...members.map((m) => ({ value: m.userId, label: m.name }))] },
    { key: "tag", label: t("filters.tag"), options: (["complaint", "urgent", "missed", "vip"] as const).map((s) => ({ value: s, label: te(`leadTag.${s}`) })) },
    { key: "priority", label: t("filters.priority"), options: [{ value: "urgent", label: t("priority.urgent") }, { value: "normal", label: t("priority.normal") }] },
  ];

  const filtered = React.useMemo(() => {
    const f = ls.filters;
    const has = (k: string) => (f[k]?.length ?? 0) > 0;
    return leads.filter((l) => {
      if (has("status") && !f.status!.includes(l.status)) return false;
      if (has("type") && !f.type!.includes(l.type)) return false;
      if (has("source") && !f.source!.includes(l.source)) return false;
      if (has("assignee") && !f.assignee!.includes(l.assigneeId ?? "none")) return false;
      if (has("tag") && !f.tag!.some((tg) => l.tags.includes(tg as Lead["tags"][number]) || (tg === "complaint" && l.type === "complaint"))) return false;
      if (has("priority") && !f.priority!.includes(l.priority)) return false;
      if (has("overdue") && sla(l)?.kind !== "late") return false;
      return matchSearch(ls.search, String(l.number), l.title, l.contactName, l.contactPhone);
    });
  }, [leads, ls.filters, ls.search, sla]);

  const patchLocal = (id: string, p: Partial<Lead>) => setLeads((list) => list.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const assign = async (l: Lead, userId: string | null) => {
    const prev = l.assigneeId;
    patchLocal(l.id, { assigneeId: userId ?? undefined });
    const r = await updateLead(l.id, { assigneeId: userId });
    if (!r.ok) { patchLocal(l.id, { assigneeId: prev }); toast.error(r.error); }
  };
  const nameOf = (id?: string) => members.find((m) => m.userId === id)?.name;

  const columns = React.useMemo<ColumnDef<Lead, unknown>[]>(() => [
    {
      id: "lead", header: t("colLead"), size: 300, accessorFn: (l) => l.title, meta: { narrow: 150 },
      cell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-xs text-fg-muted max-md:hidden">#{row.original.number}</span>
          <span className={cn("truncate text-sm", row.original.id === ls.openId ? "font-semibold" : "font-medium")}>{row.original.title}</span>
          {row.original.tags.filter((x) => x !== "complaint" || row.original.type !== "complaint").map((tg) => <Tag key={tg} tone={tg === "vip" ? "accent" : tg === "urgent" || tg === "complaint" ? "danger" : "neutral"} className="h-5 px-2">{te(`leadTag.${tg}`)}</Tag>)}
        </span>
      ),
    },
    {
      id: "contact", header: t("colContact"), size: 180, accessorFn: (l) => l.contactName || l.contactPhone, meta: { hideBelow: 520 },
      cell: ({ row }) => row.original.contactName ? <span className="truncate">{row.original.contactName}</span> : <span className="font-mono text-xs text-fg-secondary">{formatPhone(row.original.contactPhone)}</span>,
    },
    { id: "source", header: t("colSource"), size: 100, accessorFn: (l) => l.source, meta: { hideBelow: 960 }, cell: ({ row }) => <span className="text-fg-secondary">{te(`leadSource.${row.original.source}`)}</span> },
    { id: "status", header: t("colStatus"), size: 140, meta: { narrow: 92 }, accessorFn: (l) => STATUSES.indexOf(l.status), cell: ({ row }) => <LeadStatusPill status={row.original.status} /> },
    {
      id: "assignee", header: t("colAssignee"), size: 180, accessorFn: (l) => nameOf(l.assigneeId) ?? "", meta: { hideBelow: 720 },
      cell: ({ row }) => (
        <span onClick={(e) => e.stopPropagation()}>
          {canEdit ? <Menu>
            <MenuTrigger className="-ml-1 flex h-[30px] max-w-full items-center gap-1.5 rounded-full px-1 pr-2 text-left hover:bg-active">
              {row.original.assigneeId ? <><Avatar name={nameOf(row.original.assigneeId)} me={row.original.assigneeId === me} /><span className="truncate">{nameOf(row.original.assigneeId)}</span></> : <span className="pl-1 text-fg-muted">{t("unassigned")}</span>}
            </MenuTrigger>
            <MenuContent align="start">
              <MenuItem onSelect={() => assign(row.original, me)}>{t("take")}</MenuItem>
              {members.map((m) => <MenuItem key={m.userId} onSelect={() => assign(row.original, m.userId)}>{m.name}</MenuItem>)}
              <MenuItem onSelect={() => assign(row.original, null)}>{t("unassigned")}</MenuItem>
            </MenuContent>
          </Menu> : <span className="text-fg-muted">{nameOf(row.original.assigneeId) ?? t("unassigned")}</span>}
        </span>
      ),
    },
    {
      // Сначала те, кто ждёт дольше срока, потом — у кого срок ближе; заявки в работе ниже
      id: "sla", header: t("colSla"), size: 110, meta: { align: "right", narrow: 108 }, accessorFn: (l) => { const s = sla(l); return !s ? Infinity : s.kind === "late" ? -s.ms : s.kind === "left" ? s.ms : 1e12 + s.ms; },
      // Для взятой заявки «возраст» — это те же now − createdAt, что и в колонке «Создана»:
      // пока она на экране, не повторяем число дважды в соседних ячейках
      cell: ({ row, table }) => {
        const s = sla(row.original);
        if (!s) return <Dash />;
        if (s.kind === "age" && table.getColumn("created")?.getIsVisible()) return <Dash />;
        return <SlaMark sla={s} />;
      },
    },
    { id: "created", header: t("colCreated"), size: 120, accessorFn: (l) => l.createdAt, meta: { hideBelow: 860 }, cell: ({ row }) => <Tooltip content={formatDateTime(row.original.createdAt)}><span suppressHydrationWarning className="text-fg-muted">{relativeTime(row.original.createdAt)}</span></Tooltip> },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [t, te, formatDateTime, relativeTime, members, me, sla, canEdit, ls.openId]);

  const bulk = async (patch: Parameters<typeof bulkUpdateLeads>[1], label: string) => {
    const ids = [...selected];
    const r = await bulkUpdateLeads(ids, patch);
    if (!r.ok) { toast.error(r.error); router.refresh(); return; }
    toast(t("bulkDone", { count: ids.length }), { description: label });
    setSelected(new Set());
    router.refresh();
  };
  const exportCsv = () => {
    const rows = filtered.filter((l) => !selected.size || selected.has(l.id));
    const head = ["number", "title", "status", "type", "contact", "phone", "assignee", "created_at"];
    const csv = [head.join(","), ...rows.map((l) => [l.number, l.title, l.status, l.type, l.contactName ?? "", l.contactPhone ?? "", nameOf(l.assigneeId) ?? "", l.createdAt].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const openIdx = filtered.findIndex((l) => l.id === ls.openId);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} meta={filtered.length} action={canEdit && <Button variant="primary" icon={<Plus />} onClick={() => setCreateOpen(true)}>{t("createTitle")}</Button>} />
      <SplitView storageKey="leads" defaultWidth={34} onClose={() => ls.setOpenId(undefined)}
        list={
          <div className="relative flex min-h-0 flex-1 flex-col">
            <FilterBar defs={defs} values={ls.filters} onChange={ls.changeFilters} search={ls.search} onSearch={ls.setSearch} searchPlaceholder={t("searchPlaceholder")}
              views={ls.views.map((v) => ({ ...v, alert: v.id === "overdue", count: v.id === "new" ? leads.filter((l) => l.status === "new" && !l.assigneeId).length : v.id === "overdue" ? leads.filter((l) => sla(l)?.kind === "late").length : undefined }))}
              activeView={ls.view} onView={ls.applyView} onSaveView={ls.saveView}
              right={<>
                <Tooltip content={tc("export")}><button type="button" onClick={exportCsv} aria-label={tc("export")} className={buttonClass({ variant: "ghost", size: "icon-sm", className: "max-md:hidden" })}><Download aria-hidden /></button></Tooltip>
                <Segmented label={t("view")} value={mode} onChange={changeMode} items={[{ value: "kanban", label: "", title: t("kanban"), icon: <Columns3 /> }, { value: "table", label: "", title: t("table"), icon: <Rows3 /> }]} />
              </>}
              labels={{ addFilter: tc("addFilter"), clear: tc("clearFilters"), any: tc("any"), saveView: tc("saveView") }} />
            {mode === "table" ? (
              <DataTable data={filtered} columns={columns} getRowId={(l) => l.id} activeId={ls.openId} onOpen={(l) => ls.setOpenId(l.id)}
                selectable={canEdit} selected={selected} onSelectedChange={setSelected} density={ls.density} onDensity={ls.setDensity} densityLabels={densityLabels(tc)} storageKey="leads:table" highlightIds={fresh}
                columnsLabel={tc("columns")} empty={<EmptyState title={leads.length ? t("emptyFiltered") : t("empty")} />} />
            ) : (
              <Kanban leads={filtered} activeId={ls.openId} onOpen={(l) => ls.setOpenId(l.id)} nameOf={nameOf} sla={sla} fresh={fresh} me={me} canEdit={canEdit}
                onAssign={async (l, uid) => { await assign(l, uid); if (l.status === "new") { patchLocal(l.id, { status: "in_progress" }); void updateLead(l.id, { status: "in_progress" }); } toast(t("assigned")); }}
                onMove={async (l, status) => {
                  if (status === "lost") { ls.setOpenId(l.id); toast(t("lostReason"), { description: t("lostReasonPlaceholder") }); return; }
                  const prev = l.status;
                  patchLocal(l.id, { status });
                  const r = await updateLead(l.id, { status });
                  if (!r.ok) { patchLocal(l.id, { status: prev }); toast.error(r.error); router.refresh(); }
                  else toast(t("statusChanged", { status: te(`leadStatus.${status}`) }), { undoLabel: tc("undo"), undo: () => { patchLocal(l.id, { status: prev }); void updateLead(l.id, { status: prev }); } });
                }} />
            )}
            {canEdit && mode === "table" && <BulkBar count={selected.size} label={tc("selected", { count: selected.size })} onClear={() => setSelected(new Set())} clearLabel={tc("clearSelection")}>
              <Menu>
                <MenuTrigger className={buttonClass({ variant: "ghost", size: "sm" })}>{t("bulkAssign")}</MenuTrigger>
                <MenuContent>{members.map((m) => <MenuItem key={m.userId} onSelect={() => bulk({ assigneeId: m.userId }, m.name)}>{m.name}</MenuItem>)}</MenuContent>
              </Menu>
              <Menu>
                <MenuTrigger className={buttonClass({ variant: "ghost", size: "sm" })}>{t("bulkStatus")}</MenuTrigger>
                <MenuContent>{STATUSES.filter((s) => s !== "lost").map((s) => <MenuItem key={s} onSelect={() => bulk({ status: s }, te(`leadStatus.${s}`))}>{te(`leadStatus.${s}`)}</MenuItem>)}</MenuContent>
              </Menu>
              <Menu>
                <MenuTrigger className={buttonClass({ variant: "ghost", size: "sm" })}>{t("bulkTag")}</MenuTrigger>
                <MenuContent>{(["complaint", "urgent", "missed", "vip"] as const).map((s) => <MenuItem key={s} onSelect={() => bulk({ tags: [s] }, te(`leadTag.${s}`))}>{te(`leadTag.${s}`)}</MenuItem>)}</MenuContent>
              </Menu>
              <button onClick={exportCsv} className={buttonClass({ variant: "ghost", size: "sm" })}>{tc("export")}</button>
            </BulkBar>}
          </div>
        }
        detail={ls.openId ? (
          <LeadCard key={ls.openId} id={ls.openId} members={members} me={me} canEdit={canEdit} canBook={canBook} onClose={() => ls.setOpenId(undefined)}
            onNav={(d) => { const n = filtered[openIdx + d]; if (n) ls.setOpenId(n.id); }}
            onChanged={(l) => patchLocal(l.id, l)} />
        ) : undefined}
      />
      {canEdit && <CreateLeadSheet open={createOpen} onOpenChange={setCreateOpen} />}
    </div>
  );
}

function Kanban({ leads, activeId, onOpen, onMove, nameOf, sla, fresh, me, canEdit, onAssign }: {
  leads: Lead[]; activeId?: string; onOpen: (l: Lead) => void; onMove: (l: Lead, s: LeadStatus) => void;
  nameOf: (id?: string) => string | undefined; sla: ReturnType<typeof useSla>; fresh: Set<string>; me: string; canEdit: boolean; onAssign: (l: Lead, userId: string) => void;
}) {
  const te = useTranslations("enums");
  const t = useTranslations("leads");
  const NEXT: Partial<Record<LeadStatus, LeadStatus>> = { new: "in_progress", in_progress: "won", waiting: "won" };
  const columns: KanbanColumn<LeadStatus>[] = STATUSES.map((s) => ({
    key: s, label: te(`leadStatus.${s}`), ...STATUS_LOOK[s], collapsed: s === "won" || s === "lost", hint: s === "won" ? undefined : t(`hints.${s}`),
  }));
  const hot = (l: Lead) => l.priority === "urgent" || l.type === "complaint";
  // Внутри колонки сверху те, кто ждёт дольше срока, и среди них — срочные; дальше свежие
  const sorted = leads.map((l) => ({ l, late: sla(l)?.kind === "late" }))
    .sort((a, b) => Number(b.late) - Number(a.late) || Number(hot(b.l)) - Number(hot(a.l)) || b.l.createdAt.localeCompare(a.l.createdAt)).map((x) => x.l);
  return (
    <KanbanBoard columns={columns} items={sorted} getId={(l) => l.id} getColumn={(l) => l.status} onMove={onMove} onOpen={onOpen} activeId={activeId}
      storageKey="leads:kanban" highlightIds={fresh} labels={useBoardLabels()}
      renderCard={(l) => {
        const st = sla(l);
        const next = NEXT[l.status];
        const open = l.status !== "won" && l.status !== "lost";
        return (
          <>
            <div className="flex min-h-[18px] items-center justify-between gap-2 text-xs leading-[18px]">
              <span className={cn("truncate", hot(l) ? "font-semibold text-danger" : l.tags.includes("vip") ? "font-semibold text-fg" : "text-fg-muted")}>
                {te(`leadType.${l.type}`)}{l.priority === "urgent" && l.type !== "complaint" && ` · ${t("priority.urgent")}`}{l.tags.includes("vip") && ` · ${te("leadTag.vip")}`}
              </span>
              {st && <SlaMark sla={st} />}
            </div>
            <p className="line-clamp-3 text-sm font-semibold leading-[19px] tracking-[-0.01em] text-pretty">{l.title}</p>
            <div className="flex min-h-7 items-center gap-1 text-[13px]">
              <span className="mr-auto min-w-0 truncate text-fg-muted">{l.contactName || formatPhone(l.contactPhone)}</span>
              {/* Быстрые действия без открытия карточки: видны при наведении и с клавиатуры */}
              {open && l.contactPhone && <CardAction quiet title={t("callback")} onClick={() => { window.location.href = `tel:${l.contactPhone}`; }}><Phone /></CardAction>}
              {open && next && l.assigneeId && <CardAction quiet title={te(`leadStatus.${next}`)} onClick={() => onMove(l, next)}>{next === "won" ? <Check /> : <ArrowRight />}</CardAction>}
              {l.assigneeId ? <Avatar name={nameOf(l.assigneeId)} me={l.assigneeId === me} />
                : canEdit && open ? <CardAction onClick={() => onAssign(l, me)}>{t("take")}</CardAction>
                : <span className="shrink-0 text-xs text-fg-muted">{t("unassigned")}</span>}
            </div>
          </>
        );
      }} />
  );
}

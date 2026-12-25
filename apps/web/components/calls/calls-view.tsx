"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { ThumbsDown, ThumbsUp, Flag, PhoneForwarded } from "lucide-react";
import {
  Avatar, DataTable, Dash, EmptyState, FilterBar, PageHeader, Pill, SplitView, Tooltip, cn, type ColumnDef, type FilterDef, type SavedView, type Tone,
} from "@all/ui";
import type { Call, CallOutcome } from "@all/types";
import { useRealtime } from "@/lib/use-realtime";
import { densityLabels, matchSearch, useListState } from "@/lib/use-list-state";
import { dayKeyInTz, formatDuration, formatPhone, hourInTz } from "@/lib/format";
import { useFormat } from "@/lib/use-format";
import { CallCard } from "./call-card";

const OUTCOME_TONE: Record<CallOutcome, Tone> = {
  lead_created: "success", booked: "success", transferred: "info", no_result: "neutral", dropped: "warning", missed: "danger",
};

/** Итог звонка. Заливкой — запись на время и пропущенный, которому ещё не перезвонили; остальное подложкой. */
export function OutcomePill({ outcome, calledBack }: { outcome: CallOutcome; calledBack?: boolean }) {
  const te = useTranslations("enums");
  return <Pill tone={OUTCOME_TONE[outcome]} look={outcome === "booked" || (outcome === "missed" && !calledBack) ? "solid" : "tint"}>{te(`callOutcome.${outcome}`)}</Pill>;
}

/** Разговор идёт прямо сейчас. Старые записи без времени окончания живыми не считаем. */
const isLive = (c: Call) => !c.endedAt && c.outcome !== "missed" && Date.now() - new Date(c.startedAt).getTime() < 2 * 3600_000;

interface Props {
  calls: Call[];
  branches: { id: string; name: string }[];
  numbers: { id: string; e164: string }[];
  initial: { view?: string; open?: string; outcome?: string; hour?: string };
  tz: string;
}

export function CallsView({ calls: initialCalls, branches, numbers, initial, tz }: Props) {
  const t = useTranslations("calls");
  const tc = useTranslations("common");
  const te = useTranslations("enums");
  const { formatDateTime, formatListTime } = useFormat();
  const [calls, setCalls] = React.useState(initialCalls);
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());
  // Оболочка перечитывает данные, пока идёт разговор: так «На линии» сменяется итогом
  React.useEffect(() => setCalls(initialCalls), [initialCalls]);

  // Новый звонок появляется вверху таблицы без сброса прокрутки
  useRealtime((e) => {
    if (e.type !== "call.created") return;
    setCalls((list) => [e.call, ...list.filter((c) => c.id !== e.call.id)]);
    setFresh((s) => new Set(s).add(e.call.id));
    setTimeout(() => setFresh((s) => { const n = new Set(s); n.delete(e.call.id); return n; }), 3000);
  });

  const views: SavedView[] = [
    { id: "all", label: t("views.all"), filters: {} },
    { id: "today", label: t("views.today"), filters: { period: ["today"] } },
    { id: "missed", label: t("views.missed"), filters: { outcome: ["missed"], callback: ["no"] } },
    { id: "complaints", label: t("views.complaints"), filters: { complaint: ["yes"] } },
    { id: "bad", label: t("views.bad"), filters: { rating: ["down"] } },
  ];
  const ls = useListState("calls", views, {
    view: initial.view, open: initial.open,
    filters: initial.outcome ? { outcome: [initial.outcome] } : initial.view ? views.find((v) => v.id === initial.view)?.filters : undefined,
  });

  const defs: FilterDef[] = [
    { key: "period", label: t("filters.period"), multi: false, options: (["today", "yesterday", "7d", "30d"] as const).map((v) => ({ value: v, label: t(`periods.${v}`) })) },
    { key: "type", label: t("filters.type"), options: (["booking", "consultation", "order", "complaint", "reschedule", "callback", "other", "irrelevant", "spam"] as const).map((v) => ({ value: v, label: te(`callType.${v}`) })) },
    { key: "outcome", label: t("filters.outcome"), options: (["lead_created", "transferred", "no_result", "dropped", "missed"] as const).map((v) => ({ value: v, label: te(`callOutcome.${v}`) })) },
    { key: "branch", label: t("filters.branch"), options: branches.map((b) => ({ value: b.id, label: b.name })) },
    { key: "number", label: t("filters.number"), options: numbers.map((n) => ({ value: n.id, label: formatPhone(n.e164) })) },
    { key: "transferred", label: t("filters.transferred"), multi: false, options: [{ value: "yes", label: tc("yes") }, { value: "no", label: tc("no") }] },
    { key: "complaint", label: t("filters.complaint"), multi: false, options: [{ value: "yes", label: tc("yes") }] },
    { key: "flags", label: t("filters.flags"), multi: false, options: [{ value: "yes", label: tc("yes") }] },
    { key: "rating", label: t("filters.rating"), options: [{ value: "up", label: t("ratings.up") }, { value: "down", label: t("ratings.down") }, { value: "none", label: t("ratings.none") }] },
    { key: "duration", label: t("filters.duration"), options: (["short", "mid", "long"] as const).map((v) => ({ value: v, label: t(`durations.${v}`) })) },
  ];

  const filtered = React.useMemo(() => {
    const f = ls.filters;
    const now = Date.now();
    const today = dayKeyInTz(new Date().toISOString(), tz);
    const yesterday = dayKeyInTz(new Date(now - 86400_000).toISOString(), tz);
    const has = (k: string) => (f[k]?.length ?? 0) > 0;
    return calls.filter((c) => {
      if (has("period")) {
        const p = f.period![0];
        const d = dayKeyInTz(c.startedAt, tz);
        if (p === "today" && d !== today) return false;
        if (p === "yesterday" && d !== yesterday) return false;
        if (p === "7d" && now - new Date(c.startedAt).getTime() > 7 * 86400_000) return false;
        if (p === "30d" && now - new Date(c.startedAt).getTime() > 30 * 86400_000) return false;
      }
      if (initial.hour && ls.view === "today" && hourInTz(c.startedAt, tz) !== Number(initial.hour)) return false;
      if (has("type") && (!c.type || !f.type!.includes(c.type))) return false;
      if (has("outcome") && !f.outcome!.includes(c.outcome)) return false;
      if (has("callback") && c.callbackDoneAt) return false;
      if (has("branch") && (!c.branchId || !f.branch!.includes(c.branchId))) return false;
      if (has("number") && !f.number!.includes(c.numberId)) return false;
      if (has("transferred") && (f.transferred![0] === "yes") !== c.transferred) return false;
      if (has("complaint") && c.type !== "complaint") return false;
      if (has("flags") && c.flags.length === 0) return false;
      if (has("rating")) {
        const r = c.rating === 1 ? "up" : c.rating === -1 ? "down" : "none";
        if (!f.rating!.includes(r)) return false;
      }
      if (has("duration")) {
        const d = c.durationS < 30 ? "short" : c.durationS <= 180 ? "mid" : "long";
        if (!f.duration!.includes(d)) return false;
      }
      return matchSearch(ls.search, c.caller, c.contactName, c.summary);
    });
  }, [calls, ls.filters, ls.search, ls.view, tz, initial.hour]);

  const branchName = React.useCallback((id?: string) => branches.find((b) => b.id === id)?.name, [branches]);
  const columns = React.useMemo<ColumnDef<Call, unknown>[]>(() => [
    {
      id: "time", header: t("colTime"), size: 116, accessorFn: (c) => c.startedAt, meta: { narrow: 84 },
      cell: ({ row }) => <Tooltip content={formatDateTime(row.original.startedAt, tz)}><span className="block truncate font-mono text-xs text-fg-muted max-md:whitespace-normal">{formatListTime(row.original.startedAt, tz)}</span></Tooltip>,
    },
    {
      id: "caller", header: t("colCaller"), size: 220, accessorFn: (c) => c.contactName || c.caller,
      cell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-2">
          {/* Инициалы: список звонков просматривают сверху вниз, имя должно за что-то цепляться */}
          <Avatar name={row.original.contactName} className="size-[22px] text-[9px]" />
          <span className={cn("truncate text-sm", row.original.id === ls.openId ? "font-semibold" : "font-medium")}>{row.original.contactName || <span className="font-mono text-[13px]">{formatPhone(row.original.caller)}</span>}</span>
          {row.original.isNewCaller && <span className="shrink-0 text-xs text-fg-muted">{t("new")}</span>}
        </span>
      ),
    },
    { id: "duration", header: t("colDuration"), size: 76, accessorFn: (c) => c.durationS, meta: { align: "right", hideBelow: 460 }, cell: ({ row }) => row.original.durationS ? <span className="font-mono text-xs text-fg-secondary">{formatDuration(row.original.durationS)}</span> : <Dash /> },
    { id: "type", header: t("colType"), size: 130, accessorFn: (c) => c.type ?? "", meta: { hideBelow: 640 }, cell: ({ row }) => (row.original.type ? <span className={row.original.type === "complaint" ? "font-semibold text-danger" : "text-fg-secondary"}>{te(`callType.${row.original.type}`)}</span> : <Dash />) },
    {
      id: "outcome", header: t("colOutcome"), size: 170, accessorFn: (c) => c.outcome,
      cell: ({ row }) => isLive(row.original)
        ? <span className="live-ring inline-flex rounded-full p-0.5"><span className="rounded-full bg-bg px-2 text-xs font-bold leading-[18px]">{t("live")}</span></span>
        : <OutcomePill outcome={row.original.outcome} calledBack={!!row.original.callbackDoneAt} />,
    },
    {
      id: "rating", header: t("colRating"), size: 90, enableSorting: false, meta: { hideBelow: 780 },
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5 text-fg-muted">
          {row.original.rating === 1 && <ThumbsUp className="size-4 text-success" aria-label={t("rateGood")} />}
          {row.original.rating === -1 && <ThumbsDown className="size-4 text-danger" aria-label={t("rateBad")} />}
          {row.original.transferred && <PhoneForwarded className="size-4" aria-label={te("callOutcome.transferred")} />}
          {row.original.flags.length > 0 && <Tooltip content={row.original.flags.map((f) => te(`callFlag.${f}`)).join(", ")}><Flag className="size-4 text-warning" /></Tooltip>}
          {!row.original.rating && !row.original.flags.length && !row.original.transferred && <Dash />}
        </span>
      ),
    },
    { id: "branch", header: t("colBranch"), size: 120, accessorFn: (c) => c.branchId, meta: { hideBelow: 900 }, cell: ({ row }) => <span className="text-fg-secondary">{branchName(row.original.branchId) ?? "—"}</span> },
  ], [t, te, formatDateTime, formatListTime, tz, branchName, ls.openId]);

  const openIdx = filtered.findIndex((c) => c.id === ls.openId);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} meta={<span className="tabular-nums">{filtered.length}</span>} />
      <SplitView storageKey="calls" defaultWidth={42} onClose={() => ls.setOpenId(undefined)}
        list={
          <>
            <FilterBar defs={defs} values={ls.filters} onChange={ls.changeFilters} search={ls.search} onSearch={ls.setSearch} searchPlaceholder={t("searchPlaceholder")}
              views={ls.views.map((v) => ({ ...v, alert: v.id === "missed", count: v.id === "missed" ? calls.filter((c) => c.outcome === "missed" && !c.callbackDoneAt).length : undefined }))}
              activeView={ls.view} onView={ls.applyView} onSaveView={ls.saveView}
              labels={{ addFilter: tc("addFilter"), clear: tc("clearFilters"), any: tc("any"), saveView: tc("saveView") }} />
            <DataTable data={filtered} columns={columns} getRowId={(c) => c.id} activeId={ls.openId} onOpen={(c) => ls.setOpenId(c.id)}
              density={ls.density} onDensity={ls.setDensity} densityLabels={densityLabels(tc)} storageKey="calls:table" highlightIds={fresh} columnsLabel={tc("columns")}
              empty={<EmptyState title={calls.length ? t("emptyFiltered") : t("empty")} />} />
          </>
        }
        detail={ls.openId ? (
          <CallCard key={ls.openId} id={ls.openId} branchName={branchName} onClose={() => ls.setOpenId(undefined)}
            onNav={(d) => { const n = filtered[openIdx + d]; if (n) ls.setOpenId(n.id); }}
            onChanged={(c) => setCalls((list) => list.map((x) => (x.id === c.id ? { ...x, ...c } : x)))} />
        ) : undefined}
      />
    </div>
  );
}

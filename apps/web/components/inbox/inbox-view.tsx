"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowLeft, ArrowUp, Bot, Check, CheckCheck, Columns3, FileText, Globe, Image as ImageIcon, List, Lock, MessageCircle, Mic, MoreHorizontal, PanelRight, Paperclip, Pencil, Plus, Send as Tg, X,
} from "lucide-react";
import { Avatar, Button, CardAction, Dash, EmptyState, ErrorState, KanbanBoard, Kbd, Menu, MenuContent, MenuItem, MenuTrigger, PageHeader, Pill, SearchInput, SectionTitle, Segmented, Skeleton, Tabs, Tag, buttonClass, cn, toast, type KanbanColumn } from "@all/ui";
import type { ChatMessage, Conversation } from "@all/types";
import { fetchConversation } from "@/lib/read";
import { approveDraft, closeChat, createLeadFromChat, markRead, returnToAi, sendMessage, setDraftMode, simulateClientMessage, takeChat } from "@/lib/actions-1b";
import { useRealtime } from "@/lib/use-realtime";
import { useHotkey } from "@/lib/use-hotkeys";
import { useBoardLabels } from "@/lib/use-board-labels";
import { useNow } from "@/lib/use-now";
import { dayKeyInTz, formatPhone, formatTime } from "@/lib/format";
import { useFormat } from "@/lib/use-format";
import { LeadStatusPill } from "../leads/lead-status";

type Detail = NonNullable<Awaited<ReturnType<typeof fetchConversation>>>;
type Tab = "all" | "human" | "mine" | "ai" | "closed";

const CHANNEL_ICON: Record<Conversation["channel"], React.ComponentType<{ className?: string }>> = { widget: Globe, telegram: Tg, whatsapp: MessageCircle, instagram: ImageIcon, facebook: MessageCircle };
const META = ["whatsapp", "instagram", "facebook"];

/** Имена коллег: чтобы в списке стояло «Ведёт Бакыт», а не «Оператор» */
const Members = React.createContext<{ me: string; nameOf: (id?: string) => string | undefined }>({ me: "", nameOf: () => undefined });

/** Кто ведёт диалог. Маджента — только когда человека ждут прямо сейчас. */
function StatePill({ c, className }: { c: Conversation; className?: string }) {
  const t = useTranslations("inbox");
  const { me, nameOf } = React.useContext(Members);
  if (c.state === "closed") return <Pill look="outline" className={className}>{t("state.closed")}</Pill>;
  if (c.state === "operator") {
    return c.assigneeId === me ? <Pill tone="accent" className={className}>{t("state.mine")}</Pill>
      : <Pill className={className}>{t("state.by", { name: nameOf(c.assigneeId)?.split(" ")[0] ?? t("state.operator") })}</Pill>;
  }
  if (c.needsHuman) return <Pill tone="danger" look="solid" className={cn("font-semibold", className)}>{t("state.human")}</Pill>;
  return <Pill tone="ai" className={className}>{t(`state.${c.state}`)}</Pill>;
}

export function InboxView({ members, ...props }: InboxProps & { members: { userId: string; name: string }[] }) {
  const ctx = React.useMemo(() => ({ me: props.me, nameOf: (id?: string) => members.find((m) => m.userId === id)?.name }), [props.me, members]);
  return <Members.Provider value={ctx}><InboxContent {...props} /></Members.Provider>;
}

interface InboxProps { conversations: Conversation[]; me: string; openId?: string; canSimulate: boolean }

function InboxContent({ conversations: initial, me, openId: initialOpen, canSimulate }: InboxProps) {
  const t = useTranslations("inbox");
  const { relativeTime } = useFormat();
  const [list, setList] = React.useState(initial);
  const [tab, setTab] = React.useState<Tab>("all");
  const [q, setQ] = React.useState("");
  const [openId, setOpenIdState] = React.useState<string | undefined>(initialOpen);
  const [panel, setPanel] = React.useState(true);
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());
  const [mode, setModeState] = React.useState<"list" | "board">("list");
  React.useEffect(() => { try { const m = localStorage.getItem("inbox:mode"); if (m === "board" || m === "list") setModeState(m); } catch { /* ignore */ } }, []);
  const setMode = (m: "list" | "board") => { setModeState(m); try { localStorage.setItem("inbox:mode", m); } catch { /* ignore */ } };

  const setOpenId = React.useCallback((id?: string) => {
    setOpenIdState(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("open", id); else url.searchParams.delete("open");
    window.history.replaceState(null, "", url);
  }, []);

  // Новые сообщения приходят через Realtime
  useRealtime((e) => {
    if (e.type !== "message.created" && e.type !== "conversation.updated") return;
    const c = e.conversation;
    setList((l) => [c, ...l.filter((x) => x.id !== c.id)].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)));
    if (e.type === "message.created" && e.message.author === "client") {
      setFresh((s) => new Set(s).add(c.id));
      setTimeout(() => setFresh((s) => { const n = new Set(s); n.delete(c.id); return n; }), 3000);
    }
  });

  const counts: Record<Tab, number> = {
    all: list.filter((c) => c.state !== "closed").length,
    human: list.filter((c) => c.needsHuman && c.state !== "closed").length,
    mine: list.filter((c) => c.assigneeId === me && c.state !== "closed").length,
    ai: list.filter((c) => (c.state === "ai" || c.state === "draft") && !c.needsHuman).length,
    closed: list.filter((c) => c.state === "closed").length,
  };
  const filtered = list.filter((c) => {
    if (tab === "all" && c.state === "closed") return false;
    if (tab === "human" && !(c.needsHuman && c.state !== "closed")) return false;
    if (tab === "mine" && !(c.assigneeId === me && c.state !== "closed")) return false;
    if (tab === "ai" && !((c.state === "ai" || c.state === "draft") && !c.needsHuman)) return false;
    if (tab === "closed" && c.state !== "closed") return false;
    const s = q.trim().toLowerCase();
    return !s || [c.contactName, c.contactPhone, c.lastMessage].some((x) => x?.toLowerCase().includes(s));
  });
  const idx = filtered.findIndex((c) => c.id === openId);
  useHotkey("j", () => { const n = filtered[idx + 1]; if (n) setOpenId(n.id); });
  useHotkey("k", () => { const n = filtered[idx - 1]; if (n) setOpenId(n.id); });
  useHotkey("Escape", () => setOpenId(undefined));

  const matches = (c: Conversation) => { const x = q.trim().toLowerCase(); return !x || [c.contactName, c.contactPhone, c.lastMessage].some((v) => v?.toLowerCase().includes(x)); };
  const search = <SearchInput data-page-search value={q} onChange={setQ} placeholder={t("search")} className="min-w-0 flex-1" />;
  const modeSwitch = (
    <Segmented label={t("view")} value={mode} onChange={setMode} items={[{ value: "list", label: "", title: t("viewList"), icon: <List /> }, { value: "board", label: "", title: t("viewBoard"), icon: <Columns3 /> }]} />
  );
  const header = <PageHeader title={t("title")} meta={<span className={cn(counts.human > 0 && "font-semibold text-danger")}>{t("waiting", { count: counts.human })}</span>} />;
  const replace = (c: Conversation) => setList((l) => l.map((x) => (x.id === c.id ? c : x)));

  if (mode === "board") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {header}
        <div className="flex min-h-12 shrink-0 items-center gap-1.5 px-3 py-2"><div className="flex w-64 min-w-0">{search}</div><div className="ml-auto">{modeSwitch}</div></div>
        <div className="relative flex min-h-0 flex-1">
          <InboxBoard items={list.filter(matches)} me={me} activeId={openId} fresh={fresh} onOpen={(c) => setOpenId(c.id)} onChanged={replace} />
          {openId && (
            <div className="flex w-[560px] shrink-0 border-l border-line bg-bg max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-20 max-xl:shadow-[var(--shadow-pop)] max-md:static max-md:w-0">
              <ConversationPane key={openId} id={openId} me={me} onBack={() => setOpenId(undefined)} closable onChanged={replace} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1">
      {header}
      <section aria-label={t("title")} className="flex w-[328px] shrink-0 flex-col border-r border-line max-md:w-full max-md:border-r-0">
        <div className="flex h-12 shrink-0 items-center overflow-x-auto pl-3 [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] [scrollbar-width:none]">
          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} items={(["all", "human", "mine", "ai", "closed"] as Tab[]).map((k) => ({ value: k, label: t(`tabs.${k}`), count: k === "human" && counts.human ? counts.human : undefined, alert: true }))} className="pr-7" />
        </div>
        <div className="flex shrink-0 items-center gap-1.5 px-3 pb-2">{search}{modeSwitch}</div>
        <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-2">
          {filtered.length === 0 && <li><EmptyState title={list.length ? t("emptyTab") : t("empty")} /></li>}
          {filtered.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpenId(c.id)} aria-current={c.id === openId ? "true" : undefined}
                className={cn("flex w-full gap-2.5 rounded-[var(--radius-card)] p-2.5 text-left transition-colors", c.id === openId ? "bg-selected" : "hover:bg-hover", fresh.has(c.id) && "animate-[flash_3s_ease-out]")}>
                <Avatar name={c.contactName || c.contactPhone} className="size-9 text-xs font-semibold" />
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.contactName || formatPhone(c.contactPhone)}</span>
                    <span suppressHydrationWarning className="shrink-0 text-xs text-fg-muted">{relativeTime(c.lastMessageAt)}</span>
                  </span>
                  <span className={cn("truncate text-[13px]", c.unread ? "font-medium text-fg" : "text-fg-muted")}>{c.lastMessage}</span>
                  <span className="mt-[3px] flex items-center justify-between gap-2">
                    <StatePill c={c} className="h-5 px-[9px]" />
                    <span className="flex items-center gap-2 text-xs text-fg-muted">{t(`channel.${c.channel}`)}{c.unread > 0 && <Unread n={c.unread} />}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {canSimulate && <SimulateBox conversation={list.find((c) => c.id === openId)} />}
      </section>

      {openId ? (
        <ConversationPane key={openId} id={openId} me={me} panel={panel} onTogglePanel={() => setPanel((p) => !p)} onBack={() => setOpenId(undefined)} onChanged={replace} />
      ) : (
        <NothingOpen waiting={counts.human} onGo={() => {
          const first = list.find((c) => c.needsHuman && c.state !== "closed");
          if (!first) return;
          setTab("human");
          setOpenId(first.id);
        }} />
      )}
    </div>
  );
}

/**
 * Правая панель, пока диалог не выбран. Intercom не оставляет её немой: она говорит,
 * сколько разговоров ждёт человека, и уводит к первому. Диалог не открывается сам —
 * открытие помечает его прочитанным, и это должно быть решением человека.
 */
function NothingOpen({ waiting, onGo }: { waiting: number; onGo: () => void }) {
  const t = useTranslations("inbox");
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center max-md:hidden">
      <div className="flex flex-col items-center gap-1">
        <p className={cn("text-sm font-semibold", waiting > 0 ? "text-danger" : "text-success")}>{t("waiting", { count: waiting })}</p>
        <p className="max-w-[40ch] text-[13px] text-pretty text-fg-muted">{waiting > 0 ? t("selectWaiting") : t("select")}</p>
      </div>
      {waiting > 0 && <Button size="sm" onClick={onGo}>{t("goWaiting")}</Button>}
      <p className="flex items-center gap-1.5 text-xs text-fg-faint">
        <Kbd>J</Kbd><Kbd>K</Kbd><span>{t("hintMove")}</span>
      </p>
    </div>
  );
}

/** Непрочитанные: синий значит «новое» */
function Unread({ n }: { n: number }) {
  return <span className="min-w-[18px] rounded-full bg-info-solid px-1 text-center text-[11px] font-bold leading-[18px] tabular-nums text-info-solid-fg">{n}</span>;
}

function ConversationPane({ id, me, panel, onTogglePanel, onBack, closable, onChanged }: {
  id: string; me: string; onBack: () => void; onChanged: (c: Conversation) => void;
  /** Панель клиента справа; на доске для неё нет места */
  panel?: boolean; onTogglePanel?: () => void;
  /** Диалог открыт поверх доски и его нужно закрывать и на широком экране */
  closable?: boolean;
}) {
  const t = useTranslations("inbox");
  const tc = useTranslations("common");
  const { formatDateTime, formatSpan, relativeTime } = useFormat();
  const { nameOf } = React.useContext(Members);
  const [d, setD] = React.useState<Detail | null | undefined>(undefined);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(() => { setError(false); fetchConversation(id).then(setD).catch(() => setError(true)); }, [id]);
  React.useEffect(() => { load(); void markRead(id); }, [load, id]);
  const now = useNow();
  const end = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [d?.messages.length]);

  useRealtime((e) => {
    if ((e.type === "message.created" || e.type === "conversation.updated") && e.conversation.id === id) {
      setD((cur) => {
        if (!cur) return cur;
        let msgs = cur.messages;
        if (e.type === "message.created") {
          msgs = e.message.status === "draft" ? [...msgs.filter((m) => m.status !== "draft"), e.message] : [...msgs.filter((m) => m.id !== e.message.id), e.message];
        }
        return { ...cur, conversation: e.conversation, messages: msgs };
      });
      if (e.type === "message.created" && e.message.author === "client") void markRead(id);
    }
  });

  if (error) return <div className="flex-1"><ErrorState title={tc("errorTitle")} retry={load} retryLabel={tc("retry")} /></div>;
  if (d === undefined) return <div className="flex flex-1 flex-col gap-3 p-4"><Skeleton className="h-8 w-1/3" /><Skeleton className="h-24 w-2/3" /><Skeleton className="ml-auto h-16 w-1/2" /></div>;
  if (d === null) return <div className="flex-1"><ErrorState title={tc("notFound")} /></div>;
  const c = d.conversation;
  const apply = (r: { ok: boolean; error?: string; data?: unknown }) => {
    if (!r.ok) { toast.error(r.error ?? ""); return false; }
    if (r.data && typeof r.data === "object" && "state" in r.data) { const conv = r.data as Conversation; setD({ ...d, conversation: conv }); onChanged(conv); }
    load();
    return true;
  };
  const windowLeft = META.includes(c.channel) ? (c.windowExpiresAt ? new Date(c.windowExpiresAt).getTime() - now : -1) : null;
  const windowClosed = windowLeft != null && windowLeft <= 0;
  const draft = d.messages.find((m) => m.status === "draft");
  const mine = c.state === "operator" && c.assigneeId === me;
  const left = windowLeft != null && !windowClosed ? formatSpan(windowLeft) : "";
  const status = c.state === "closed" ? t("head.closed") : mine ? t("taken") : c.state === "operator" ? t("head.by", { name: nameOf(c.assigneeId) ?? t("state.operator") }) : t(c.needsHuman ? "head.human" : `head.${c.state}`);
  const createLead = async () => {
    const r = await createLeadFromChat(c.id, c.lastMessage.slice(0, 80) || t("leadTitle"));
    if (r.ok) toast.success(t("leadCreated", { number: r.data!.number })); else toast.error(r.error);
    load();
  };
  const big = "max-md:h-11 max-md:text-[15px]";

  return (
    <>
      <section aria-label={c.contactName || formatPhone(c.contactPhone)} className="flex min-w-0 flex-1 flex-col bg-bg max-md:fixed max-md:inset-0 max-md:z-40">
        <header className="flex min-h-[58px] shrink-0 items-center gap-2 border-b border-line px-5 py-2 max-md:gap-1 max-md:py-2.5 max-md:pl-2 max-md:pr-4">
          <button type="button" onClick={onBack} aria-label={tc("back")} className={cn("inline-flex size-[30px] shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover max-md:size-11 max-md:text-fg", closable ? "-ml-2" : "md:hidden")}><ArrowLeft className="size-5" /></button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-[17px] font-bold leading-[22px] tracking-[-0.02em] max-md:text-lg">{c.contactName || formatPhone(c.contactPhone)}</h2>
            <p className="truncate text-[13px] leading-[18px] text-fg-muted" title={status}>{t(`channel.${c.channel}`)} · <span className={cn(c.needsHuman && c.state !== "operator" && c.state !== "closed" && "font-semibold text-danger")}>{status}</span></p>
          </div>
          {windowLeft != null && (windowClosed || windowLeft < 3 * 3600_000) && <Pill tone={windowClosed ? "danger" : "warning"} className="max-lg:hidden">{windowClosed ? t("windowShut") : t("windowSoon", { time: left })}</Pill>}
          <Button className="max-lg:hidden" onClick={createLead}>{t("createLead")}</Button>
          {mine
            ? <Button variant="ai" className={big} onClick={async () => apply(await returnToAi(c.id))}>{t("returnAi")}</Button>
            : c.state !== "closed" && <Button variant="primary" className={big} onClick={async () => { if (apply(await takeChat(c.id))) toast(t("taken")); }}>{t("take")}</Button>}
          <Menu>
            <MenuTrigger aria-label={t("more")} title={t("more")} className={buttonClass({ variant: "ghost", size: "icon", className: "max-md:size-11" })}><MoreHorizontal aria-hidden /></MenuTrigger>
            <MenuContent>
              <MenuItem className="lg:hidden" icon={<Plus />} onSelect={createLead}>{t("createLead")}</MenuItem>
              {c.state !== "closed" && c.state !== "operator" && <MenuItem icon={c.state === "draft" ? <Check /> : <Pencil />} onSelect={async () => { apply(await setDraftMode(c.id, c.state !== "draft")); }}>{t(c.state === "draft" ? "draftModeOff" : "draftModeOn")}</MenuItem>}
              {onTogglePanel && <MenuItem className="max-xl:hidden" icon={<PanelRight />} onSelect={onTogglePanel}>{t(panel ? "panelHide" : "panelShow")}</MenuItem>}
              {c.state !== "closed" && <MenuItem icon={<X />} onSelect={async () => { apply(await closeChat(c.id)); }}>{t("closeChat")}</MenuItem>}
            </MenuContent>
          </Menu>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 max-md:px-4">
          <ol className="mx-auto flex min-h-full max-w-3xl flex-col justify-end gap-3.5">
            {d.messages.filter((m) => m.status !== "draft").map((m, i, arr) => <Bubble key={m.id} m={m} now={now} newDay={i === 0 || dayKeyInTz(m.createdAt) !== dayKeyInTz(arr[i - 1]!.createdAt)} />)}
          </ol>
          <div ref={end} />
        </div>

        {draft && c.state === "draft" && <DraftBox c={c} draft={draft} disabled={windowClosed} onDone={load} />}
        <Composer c={c} templates={d.templates} quick={d.quickReplies} windowClosed={windowClosed} onSent={load} />
      </section>

      {/* Клиент: контакт, заявки, прошлые обращения */}
      {panel && (
        <aside aria-label={t("contact")} className="flex w-[288px] shrink-0 flex-col gap-5 overflow-y-auto border-l border-line px-5 py-4 max-xl:hidden">
          <section className="flex flex-col gap-2.5">
            <SectionTitle aside={c.contactId && <Link href={`/app/contacts?open=${c.contactId}`} className="text-[13px] font-semibold text-link hover:underline">{tc("open")}</Link>}>{t("contact")}</SectionTitle>
            <dl className="flex flex-col gap-2.5">
              {c.contactPhone && <Info label={t("phone")}><a href={`tel:${c.contactPhone}`} className="font-mono text-[13px] hover:underline">{formatPhone(c.contactPhone)}</a></Info>}
              <Info label={t("channels")}>{(d.contact?.channels ?? [c.channel]).map((ch) => ch === "phone" ? t("phone") : t.has(`channel.${ch}`) ? t(`channel.${ch}` as "channel.widget") : ch).join(", ")}</Info>
              {left && <Info label={t("windowTitle")}>{t("windowLeft", { time: left })}</Info>}
              {d.contact?.notes && <Info label={t("notes")}><span className="text-[13px] font-normal text-pretty">{d.contact.notes}</span></Info>}
            </dl>
          </section>
          <section className="flex flex-col gap-2">
            <SectionTitle>{t("leads")}</SectionTitle>
            {d.leads.length === 0 ? <p className="text-[13px] text-fg-muted">{t("noLeads")}</p> : d.leads.map((l) => (
              <Link key={l.id} href={`/app/leads?open=${l.id}`} className="flex flex-col items-start gap-1.5 rounded-[var(--radius-card)] border border-line px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-hover">
                <span className="line-clamp-2 text-[13px] font-semibold">{l.title}</span><LeadStatusPill status={l.status} className="h-5" />
              </Link>
            ))}
          </section>
          <section className="flex flex-col gap-2">
            <SectionTitle>{t("history")}</SectionTitle>
            <ul className="flex flex-col gap-2 text-[13px]">
              {d.otherChats.map((o) => <li key={o.id} className="flex flex-col"><span className="text-xs text-fg-muted">{relativeTime(o.lastMessageAt)}, {t(`channel.${o.channel}`)}</span><span className="line-clamp-2">{o.lastMessage}</span></li>)}
              {d.timeline.map((i) => <li key={i.id}><Link href={i.href ?? "#"} className="group flex flex-col"><span className="text-xs text-fg-muted">{formatDateTime(i.at)}</span><span className="line-clamp-2 group-hover:underline">{i.title}</span></Link></li>)}
              {!d.timeline.length && !d.otherChats.length && <li><Dash /></li>}
            </ul>
          </section>
        </aside>
      )}
    </>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col"><dt className="text-xs leading-[17px] text-fg-muted">{label}</dt><dd className="text-sm font-medium">{children}</dd></div>;
}

function Bubble({ m, now, newDay }: { m: ChatMessage; now: number; newDay: boolean }) {
  const t = useTranslations("inbox");
  const tc = useTranslations("common");
  const { formatDate } = useFormat();
  const { me, nameOf } = React.useContext(Members);
  const key = dayKeyInTz(m.createdAt);
  const day = newDay && <span className="self-center text-xs font-semibold text-fg-muted">{key === dayKeyInTz(new Date(now).toISOString()) ? tc("today") : key === dayKeyInTz(new Date(now - 86400_000).toISOString()) ? tc("yesterday") : formatDate(m.createdAt)}</span>;
  if (m.author === "system") {
    return <li data-author="system" className="flex flex-col gap-3.5">{day}<span className="self-center rounded-full bg-neutral px-3 py-0.5 text-center text-xs font-semibold text-fg-secondary">{m.body} · {formatTime(m.createdAt)}</span></li>;
  }
  const out = m.direction === "out";
  const who = m.author === "ai" ? t("ai") : m.author === "operator" ? (m.authorId && m.authorId !== me ? nameOf(m.authorId) ?? t("you") : t("you")) : "";
  return (
    <li data-author={m.author} className={cn("flex flex-col gap-1", out ? "items-end" : "items-start")}>
      {day}
      <div className={cn("flex max-w-[440px] flex-col gap-2 px-3.5 py-2.5 text-sm leading-[21px] max-md:max-w-[85%] max-md:text-[15px] max-md:leading-[22px]",
        out ? "rounded-[18px_18px_6px_18px]" : "rounded-[18px_18px_18px_6px]",
        m.author === "client" && "bg-active", m.author === "ai" && "bg-ai-bg", m.author === "operator" && "bg-accent text-accent-fg")}>
        {m.attachments.map((a, i) => a.kind === "voice" ? (
          <div key={i} className="flex flex-col gap-2">
            <span className="flex w-[280px] max-w-full items-center gap-2.5"><Mic className="size-4 shrink-0" aria-label={t("voice")} /><span aria-hidden className="flex h-6 flex-1 items-center justify-between">{Array.from({ length: 32 }, (_, j) => <span key={j} className="w-0.5 rounded-full bg-current" style={{ height: `${26 + ((j * 37) % 74)}%` }} />)}</span><span className="shrink-0 font-mono text-xs opacity-75">0:{String(a.durationS ?? 0).padStart(2, "0")}</span></span>
            {m.transcript && <span className="text-pretty">{m.transcript}</span>}
          </div>
        ) : (
          <span key={i} className="flex items-center gap-1.5 rounded-[var(--radius-ui)] bg-hover px-2.5 py-1.5 text-[13px]">{a.kind === "image" ? <ImageIcon className="size-4 shrink-0" /> : <FileText className="size-4 shrink-0" />}<span className="truncate">{a.name}</span></span>
        ))}
        {m.body && <span className="whitespace-pre-wrap text-pretty">{m.body}</span>}
      </div>
      <span className="flex items-center gap-1 text-xs text-fg-muted">
        {who && <span className={cn("font-semibold", m.author === "ai" ? "text-ai" : "text-fg")}>{who}</span>}<span className="tabular-nums">{formatTime(m.createdAt)}</span>
        {out && (m.status === "delivered" ? <CheckCheck className="size-3.5" aria-label={t("delivered")} /> : <Check className="size-3.5" aria-label={t("sent")} />)}
      </span>
    </li>
  );
}

/** Черновик AI с кнопками «Отправить» и «Изменить» */
function DraftBox({ c, draft, disabled, onDone }: { c: Conversation; draft: ChatMessage; disabled: boolean; onDone: () => void }) {
  const t = useTranslations("inbox");
  const [edit, setEdit] = React.useState(false);
  const [text, setText] = React.useState(draft.body ?? "");
  React.useEffect(() => setText(draft.body ?? ""), [draft.body]);
  const send = async (body?: string) => { const r = await approveDraft(c.id, draft.id, body); if (!r.ok) toast.error(r.error); onDone(); };
  return (
    <div className="mx-5 mb-3 flex max-h-[45%] shrink-0 flex-col gap-2.5 overflow-y-auto rounded-[var(--radius-panel)] bg-ai-bg px-4 py-3.5 max-md:mx-3">
      <p className="text-[13px]"><span className="font-bold text-ai">{t("draft")}</span><span className="text-fg-secondary">, {t("draftHint")}</span></p>
      {edit ? <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3} aria-label={t("draftEdit")} className="w-full rounded-[var(--radius-ui)] border border-[var(--input-focus)] bg-bg px-3 py-2 text-sm leading-[21px] shadow-[var(--input-ring)] focus:outline-none" />
        : <p className="text-sm leading-[21px] text-pretty">{draft.body}</p>}
      <div className="flex gap-1.5">
        <Button variant="primary" className="max-md:h-11 max-md:flex-1 max-md:justify-center max-md:text-[15px]" disabled={disabled} onClick={() => send(edit ? text : undefined)}>{t("draftSend")}</Button>
        {!edit && <Button className="max-md:h-11 max-md:flex-1 max-md:justify-center max-md:text-[15px]" onClick={() => setEdit(true)}>{t("draftEdit")}</Button>}
      </div>
    </div>
  );
}

/** Поле ответа: текст, вложения, быстрые ответы по «/», шаблоны вне окна */
function Composer({ c, templates, quick, windowClosed, onSent }: { c: Conversation; templates: { key: string; text: string }[]; quick: { key: string; text: string }[]; windowClosed: boolean; onSent: () => void }) {
  const t = useTranslations("inbox");
  const [text, setText] = React.useState("");
  const [files, setFiles] = React.useState<{ kind: "image" | "file"; name: string }[]>([]);
  const [pending, start] = React.useTransition();
  const hintId = React.useId();
  const slash = text.startsWith("/") ? text.slice(1).toLowerCase() : null;
  const suggestions = slash != null ? quick.filter((x) => x.key.startsWith(slash)) : [];
  const fill = (tpl: string) => tpl.replace("{{name}}", c.contactName?.split(" ")[0] ?? "");
  const send = (template?: string, body = text) => start(async () => {
    const r = await sendMessage(c.id, { body, template, attachments: files });
    if (!r.ok) { toast.error(r.error); return; }
    setText(""); setFiles([]); onSent();
  });
  if (c.state === "closed") return <div className="shrink-0 border-t border-line px-5 py-3.5 text-center text-[13px] text-fg-muted">{t("closedNote")}</div>;
  if (windowClosed) {
    return (
      <div className="flex shrink-0 flex-col gap-2.5 border-t border-line px-5 py-3.5 max-md:px-4 max-md:pb-6">
        <p className="flex items-start gap-2 text-[13px] text-danger"><Lock className="mt-0.5 size-4 shrink-0" />{t("windowClosed")}</p>
        <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
          {templates.map((tpl) => (
            <button key={tpl.key} type="button" disabled={pending} onClick={() => send(tpl.key, fill(tpl.text))} className="rounded-[var(--radius-card)] border border-line px-3.5 py-2.5 text-left text-[13px] transition-colors hover:border-line-strong hover:bg-hover">
              <span className="block text-xs text-fg-muted">{t("templates")} · {tpl.key}</span>{fill(tpl.text)}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="relative shrink-0 border-t border-line px-5 py-3 max-md:px-3 max-md:pb-6">
      {suggestions.length > 0 && (
        <ul className="absolute bottom-full left-5 mb-1 w-80 max-w-[calc(100%-40px)] rounded-[var(--radius-card)] bg-elevated p-1 shadow-[var(--shadow-pop)]">
          <li className="px-2.5 py-1.5 text-xs text-fg-muted">{t("quick")}</li>
          {suggestions.map((s) => <li key={s.key}><button type="button" onClick={() => setText(s.text)} className="w-full rounded-[8px] px-2.5 py-1.5 text-left text-[13px] hover:bg-hover"><span className="font-mono text-xs text-fg-muted">/{s.key}</span> {s.text}</button></li>)}
        </ul>
      )}
      {files.length > 0 && <div className="mb-2 flex flex-wrap gap-1">{files.map((f) => <Tag key={f.name} onRemove={() => setFiles(files.filter((x) => x !== f))}>{f.name}</Tag>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(); }} className="flex items-end gap-2">
        <label className="inline-flex size-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg max-md:size-[46px]" aria-label={t("attach")}>
          <Paperclip className="size-[18px]" />
          <input type="file" multiple className="sr-only" onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? []).map((f) => ({ kind: f.type.startsWith("image/") ? "image" as const : "file" as const, name: f.name }))])} />
        </label>
        <div className="relative flex min-w-0 flex-1">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder={t("placeholder")} aria-describedby={hintId}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && text.trim() && suggestions.length === 0) { e.preventDefault(); send(); } }}
            className="field-sizing-content max-h-32 min-h-[38px] min-w-0 flex-1 resize-none rounded-[var(--radius-ui)] border border-[var(--border-input)] bg-bg px-3.5 py-2 text-sm leading-5 placeholder:text-fg-muted focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none max-md:min-h-[46px] max-md:rounded-[12px] max-md:py-3 max-md:text-base" />
          {/* На телефоне косая черта далеко на клавиатуре, и места под подсказку нет */}
          <span id={hintId} className={cn("pointer-events-none absolute right-3.5 top-0 text-[13px] leading-[38px] text-fg-muted max-md:hidden", text && "hidden")}>{t("quickHint")}</span>
        </div>
        <Button type="submit" size="icon" variant="primary" aria-label={t("send")} loading={pending} disabled={!text.trim()} className={cn("size-[38px] max-md:size-[46px]", !text.trim() && "bg-active text-fg-muted opacity-100!")}>{!pending && <ArrowUp strokeWidth={2.25} />}</Button>
      </form>
    </div>
  );
}

/** Тест канала: сообщение «от клиента», чтобы проверить ответ AI и черновики */
function SimulateBox({ conversation }: { conversation?: Conversation }) {
  const t = useTranslations("inbox");
  const [text, setText] = React.useState("");
  const [channel, setChannel] = React.useState<"telegram" | "widget" | "whatsapp">("telegram");
  // Сообщение уходит в открытый диалог (если он не закрыт), иначе — новый диалог в выбранном канале
  const target = conversation && conversation.state !== "closed" && conversation.channel !== "instagram" && conversation.channel !== "facebook" ? conversation : undefined;
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!text.trim()) return;
      const r = await simulateClientMessage(target ? { conversationId: target.id, channel: target.channel as "telegram", contactId: target.contactId, body: text } : { channel, body: text });
      if (!r.ok) toast.error(r.error);
      setText("");
    }}
      className="flex shrink-0 flex-col gap-1.5 border-t border-line bg-subtle px-3 py-2.5">
      <span className="text-xs text-fg-muted">{t("simulate")}</span>
      <div className="flex gap-1.5">
        <select value={target ? target.channel : channel} disabled={!!target} onChange={(e) => setChannel(e.target.value as typeof channel)} className="h-[30px] rounded-[var(--radius-ui)] border border-[var(--border-input)] bg-bg px-2 text-[13px] disabled:opacity-60" aria-label={t("channelLabel")}>
          <option value="telegram">Telegram</option><option value="widget">{t("channel.widget")}</option><option value="whatsapp">WhatsApp</option>
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("simulatePh")} className="h-[30px] min-w-0 flex-1 rounded-[var(--radius-ui)] border border-[var(--border-input)] bg-bg px-2.5 text-[13px] placeholder:text-fg-muted focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none" />
      </div>
    </form>
  );
}

type BoardCol = "human" | "ai" | "draft" | "operator" | "closed";
const boardColumn = (c: Conversation): BoardCol =>
  c.state === "closed" ? "closed" : c.state === "operator" ? "operator" : c.needsHuman ? "human" : c.state === "draft" ? "draft" : "ai";

/** Доска чатов: перетаскивание = действие («Взять чат», «Вернуть AI», «Черновик», «Закрыть») */
function InboxBoard({ items, me, activeId, fresh, onOpen, onChanged }: { items: Conversation[]; me: string; activeId?: string; fresh: Set<string>; onOpen: (c: Conversation) => void; onChanged: (c: Conversation) => void }) {
  const t = useTranslations("inbox");
  const { relativeTime } = useFormat();
  const now = useNow();
  const columns: KanbanColumn<BoardCol>[] = [
    { key: "human", label: t("tabs.human"), tone: "danger", look: "solid", hint: t("board.human"), dropDisabled: t("board.humanDrop") },
    { key: "ai", label: t("tabs.ai"), tone: "ai", hint: t("board.ai") },
    { key: "draft", label: t("state.draft"), tone: "ai", look: "solid", hint: t("board.draft") },
    { key: "operator", label: t("board.operatorTitle"), tone: "accent", hint: t("board.operator") },
    { key: "closed", label: t("tabs.closed"), look: "outline", collapsed: true },
  ];
  const run = async (p: Promise<{ ok: boolean; error?: string; data?: unknown }>, ok?: string) => {
    const r = await p;
    if (!r.ok) { toast.error(r.error ?? ""); return; }
    if (r.data && typeof r.data === "object" && "state" in r.data) onChanged(r.data as Conversation);
    if (ok) toast(ok);
  };
  const move = async (c: Conversation, to: BoardCol) => {
    if (to === "operator") return run(takeChat(c.id), t("taken"));
    if (to === "closed") return run(closeChat(c.id));
    if (c.state === "operator") await run(returnToAi(c.id));
    if (to === "draft") return run(setDraftMode(c.id, true));
    if (to === "ai") return run(setDraftMode(c.id, false));
  };
  const sorted = [...items].sort((a, b) => b.unread - a.unread || b.lastMessageAt.localeCompare(a.lastMessageAt));
  return (
    <KanbanBoard columns={columns} items={sorted} getId={(c) => c.id} getColumn={boardColumn} onMove={move} onOpen={onOpen} activeId={activeId}
      storageKey="inbox:board" highlightIds={fresh} labels={useBoardLabels()}
      renderCard={(c) => {
        const Icon = CHANNEL_ICON[c.channel];
        const closedWindow = META.includes(c.channel) && (!c.windowExpiresAt || new Date(c.windowExpiresAt).getTime() < now);
        // Те же признаки, что у строки списка: лицо, имя, канал, время, статус, непрочитанные
        return (
          <>
            <div className="flex items-center gap-2">
              <Avatar name={c.contactName || c.contactPhone} className="size-8 text-[11px] font-semibold" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold leading-5">{c.contactName || formatPhone(c.contactPhone)}</span>
                <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-fg-muted">
                  <Icon className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{t(`channel.${c.channel}`)}, <span suppressHydrationWarning>{relativeTime(c.lastMessageAt)}</span></span>
                </span>
              </span>
              {c.unread > 0 && <span className="self-start pt-px"><Unread n={c.unread} /></span>}
              {c.state !== "closed" && <CardAction quiet className="-mr-1.5 -mt-1 self-start" title={t("closeChat")} onClick={() => move(c, "closed")}><X /></CardAction>}
            </div>
            <p className={cn("line-clamp-2 text-[13px] leading-[18px]", c.unread ? "font-medium" : "text-fg-muted")}>{c.lastMessage}</p>
            <div className="flex min-h-7 items-center gap-1">
              <span className="mr-auto flex min-w-0 items-center gap-1.5">
                <StatePill c={c} className="h-5 min-w-0 px-[9px]" />
                {closedWindow && <Lock className="size-3.5 shrink-0 text-danger" aria-label={t("windowClosed")} />}
              </span>
              {c.state !== "operator" && c.state !== "closed" && <CardAction onClick={() => move(c, "operator")}>{t("takeShort")}</CardAction>}
              {c.state === "operator" && c.assigneeId === me && <CardAction className="border-transparent bg-ai-bg text-ai hover:border-transparent hover:bg-ai-bg hover:text-ai hover:brightness-95" onClick={() => move(c, "ai")}><Bot />{t("returnAi")}</CardAction>}
            </div>
          </>
        );
      }} />
  );
}

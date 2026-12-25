"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowUp, Ban, CalendarPlus, Check, ChevronDown, Loader2, Phone } from "lucide-react";
import {
  Avatar, Button, Dash, ErrorState, Menu, MenuContent, MenuItem, MenuTrigger, Pill, Popover, PopoverContent, PopoverTrigger, SectionTitle, Select, Skeleton, Tag, Textarea, buttonClass, cn, toast,
} from "@all/ui";
import type { Lead, LeadEvent } from "@all/types";
import { fetchLead } from "@/lib/read";
import { commentLead, updateLead } from "@/lib/actions";
import { formatPhone, leadEventStatus } from "@/lib/format";
import { completeMention, mentionQuery, splitMentions } from "@/lib/text-patterns";
import { useFormat } from "@/lib/use-format";
import { CallPlayer, useCallPlayback } from "../calls/call-player";
import { CardNav } from "../calls/call-card";
import { useCallRecording } from "@/lib/use-call-recording";
import { LeadStatusPill, STATUSES } from "./lead-status";
import { useSla } from "./use-sla";
import type { MemberLite } from "./leads-view";

type Detail = NonNullable<Awaited<ReturnType<typeof fetchLead>>>;

const FIELDS_BY_TYPE: Record<Lead["type"], string[]> = {
  booking: ["service", "preferred_time", "branch", "car", "comment"],
  reschedule: ["service", "preferred_time", "branch", "comment"],
  consultation: ["service", "car", "comment"],
  complaint: ["service", "comment"],
  callback: ["comment"],
  order: ["service", "comment"],
  other: ["comment"],
};

export function LeadCard({ id, members, me, canEdit, canBook, onClose, onNav, onChanged }: { id: string; members: MemberLite[]; me: string; canEdit: boolean; canBook: boolean; onClose: () => void; onNav: (d: 1 | -1) => void; onChanged: (l: Lead) => void }) {
  const tc = useTranslations("common");
  const [data, setData] = React.useState<Detail | null | undefined>(undefined);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(() => { setError(false); fetchLead(id).then(setData).catch(() => setError(true)); }, [id]);
  React.useEffect(load, [load]);
  if (error) return <ErrorState title={tc("errorTitle")} retry={load} retryLabel={tc("retry")} />;
  if (data === undefined) return <div className="flex flex-col gap-3 p-5"><Skeleton className="h-7 w-2/3" /><Skeleton className="h-9" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  if (data === null) return <ErrorState title={tc("notFound")} />;
  return <Body d={data} members={members} me={me} canEdit={canEdit} canBook={canBook} onClose={onClose} onNav={onNav} reload={load}
    onPatched={(l) => { setData({ ...data, lead: l }); onChanged(l); }} />;
}

function Body({ d, members, me, canEdit, canBook, onClose, onNav, onPatched, reload }: { d: Detail; members: MemberLite[]; me: string; canEdit: boolean; canBook: boolean; onClose: () => void; onNav: (d: 1 | -1) => void; onPatched: (l: Lead) => void; reload: () => void }) {
  const t = useTranslations("leads");
  const te = useTranslations("enums");
  const { formatSpan, relativeTime } = useFormat();
  const l = d.lead;
  const sla = useSla()(l);
  const nameOf = (id?: string) => members.find((m) => m.userId === id)?.name;
  const active = l.status !== "won" && l.status !== "lost";
  const free = canEdit && !l.assigneeId && active;

  const patch = async (p: Parameters<typeof updateLead>[1], ok?: string) => {
    const r = await updateLead(l.id, p);
    if (!r.ok) { toast.error(r.error); reload(); return false; }
    onPatched(r.data!);
    if (ok) toast(ok);
    reload();
    return true;
  };

  const fieldKeys = Array.from(new Set([...(FIELDS_BY_TYPE[l.type] ?? []), ...Object.keys(l.payload)])).sort((a, b) => Number(a === "comment") - Number(b === "comment"));
  // На телефоне кнопки крупнее и лежат под большим пальцем, внизу карточки
  const big = "max-md:h-[50px] max-md:px-3.5 max-md:text-base max-md:[&_svg]:size-[18px]";

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="lead-card">
      <div className="flex shrink-0 flex-col gap-3 px-5 pt-3 max-md:px-4">
        <CardNav onNav={onNav} onClose={onClose}>
          <span className="truncate"><span className="font-mono text-xs">#{l.number}</span> · {te(`leadType.${l.type}`)} · {te(`leadSource.${l.source}`)}</span>
        </CardNav>
        <h2 className="font-display text-[22px] font-bold leading-[27px] tracking-[-0.03em] text-balance max-md:text-[26px] max-md:leading-[31px]">
          <InlineText value={l.title} editable={canEdit} onSave={(v) => patch({ title: v })} className="font-display text-[length:inherit] font-bold leading-[inherit] tracking-[inherit]" />
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <Menu>
            <MenuTrigger className="inline-flex rounded-full hover:brightness-95"><LeadStatusPill status={l.status} menu className="h-[26px]" /></MenuTrigger>
            <MenuContent align="start">{STATUSES.filter((s) => s !== "lost").map((s) => <MenuItem key={s} onSelect={() => patch({ status: s }, t("statusChanged", { status: te(`leadStatus.${s}`) }))}>{te(`leadStatus.${s}`)}</MenuItem>)}</MenuContent>
          </Menu>
          {l.priority === "urgent" && active && <Pill tone="danger" className="h-[26px]">{t("priority.urgent")}</Pill>}
          {sla && <Pill tone={sla.kind === "late" ? "danger" : "neutral"} className="h-[26px]">{t(`sla.${sla.kind}`, { time: formatSpan(sla.ms) })}</Pill>}
          {canEdit ? <Menu>
            <MenuTrigger className="inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-full border border-line px-1 pr-2.5 text-xs font-medium hover:bg-hover">
              {l.assigneeId ? <><Avatar name={nameOf(l.assigneeId)} me={l.assigneeId === me} className="size-[18px] text-[8px]" /><span className="truncate">{nameOf(l.assigneeId)}</span></> : <span className="pl-1.5 text-fg-muted">{t("unassigned")}</span>}
            </MenuTrigger>
            <MenuContent align="start">{members.map((m) => <MenuItem key={m.userId} onSelect={() => patch({ assigneeId: m.userId }, t("assigned"))}>{m.name}</MenuItem>)}</MenuContent>
          </Menu> : <span className="text-xs text-fg-muted">{l.assigneeId ? nameOf(l.assigneeId) : t("unassigned")}</span>}
          {l.tags.filter((x) => x !== "urgent" && !(x === "complaint" && l.type === "complaint")).map((x) => <Tag key={x} tone={x === "vip" ? "accent" : x === "complaint" ? "danger" : "neutral"} className="h-[26px]">{te(`leadTag.${x}`)}</Tag>)}
        </div>
      </div>

      {active && (
        <div className="flex shrink-0 gap-1.5 border-b border-line px-5 pb-4 pt-3 max-md:order-last max-md:gap-2 max-md:border-b-0 max-md:border-t max-md:px-4 max-md:pb-6">
          {free
            ? <Button size="lg" variant="primary" className={cn("flex-1 justify-center", big)} onClick={() => patch({ assigneeId: me, status: "in_progress" }, t("assigned"))}>{t("take")}</Button>
            : canBook && <Link href={`/app/calendar?lead=${l.id}`} className={buttonClass({ size: "lg", variant: "primary", className: cn("flex-1 justify-center", big) })}><CalendarPlus aria-hidden />{t("book")}</Link>}
          {l.contactPhone && <a href={`tel:${l.contactPhone}`} className={buttonClass({ size: "lg", variant: free || canBook ? "secondary" : "primary", className: cn("justify-center", !free && !canBook && "flex-1", big) })}><Phone aria-hidden className="max-md:hidden" />{t("callback")}</a>}
          <CloseButton className={big} onWon={() => patch({ status: "won" }, t("statusChanged", { status: te("leadStatus.won") }))}
            onLost={(reason) => patch({ status: "lost", lostReason: reason }, t("statusChanged", { status: te("leadStatus.lost") }))} />
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 max-md:px-4 max-md:pb-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {fieldKeys.map((k) => (
            <div key={k} className={cn("flex min-w-0 flex-col", k === "comment" && "col-span-2")}>
              <dt className="text-xs leading-[17px] text-fg-muted">{t.has(`payloadKeys.${k}`) ? t(`payloadKeys.${k}`) : k}</dt>
              <dd><InlineText value={l.payload[k] ?? ""} editable={canEdit} multiline={k === "comment"} onSave={(v) => patch({ payload: { ...l.payload, [k]: v } })} className="text-sm font-medium" /></dd>
            </div>
          ))}
          {l.lostReason && <div className="col-span-2 flex flex-col"><dt className="text-xs leading-[17px] text-fg-muted">{t("lostReason")}</dt><dd className="text-sm font-medium">{l.lostReason}</dd></div>}
        </dl>

        {d.call && <RelatedCall call={d.call} />}
        {d.dialog && d.dialog.length > 0 && <RelatedDialog messages={d.dialog} />}

        <section className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0 truncate font-display text-[15px] font-bold leading-5 tracking-[-0.02em]">
              {l.contactId ? <Link href={`/app/contacts?open=${l.contactId}`} className="hover:underline hover:underline-offset-[3px]">{l.contactName || t("noName")}</Link> : l.contactName || t("noName")}
            </h3>
            {l.contactPhone && <a href={`tel:${l.contactPhone}`} className="shrink-0 font-mono text-[13px] text-fg-muted hover:text-fg">{formatPhone(l.contactPhone)}</a>}
          </div>
          {d.history.length > 0 && (
            <ul className="flex flex-col gap-1.5" aria-label={t("contactHistory")}>
              {d.history.map((h) => (
                <li key={h.id}><Link href={h.href ?? "#"} className="group flex gap-3 text-[13px]">
                  <span className="w-[106px] shrink-0 whitespace-nowrap text-fg-muted">{relativeTime(h.at)}</span><span className="line-clamp-2 min-w-0 text-pretty group-hover:underline group-hover:underline-offset-2">{h.title}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-1.5">
          <SectionTitle>{t("comments")}</SectionTitle>
          <ol className="flex flex-col gap-1.5">
            {d.events.map((e) => <EventRow key={e.id} e={e} nameOf={nameOf} />)}
          </ol>
        </section>
        {canEdit && <CommentBox leadId={l.id} members={members} onSent={reload} />}
      </div>
    </div>
  );
}

function RelatedCall({ call }: { call: NonNullable<Detail["call"]> }) {
  const t = useTranslations("leads");
  const { formatDateTime } = useFormat();
  const durationMs = call.turns.length ? call.turns.at(-1)!.endMs + 500 : call.durationS * 1000;
  const recording = useCallRecording(call.id, call.recordingStatus);
  const pb = useCallPlayback(durationMs, recording.url);
  const { onPlaybackError } = recording;
  React.useEffect(() => { if (pb.error === "load") onPlaybackError(); }, [pb.error, onPlaybackError]);
  return (
    <section aria-label={t("relatedCall")} className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-line p-3.5">
      {call.turns.length > 0 && <CallPlayer turns={call.turns} durationMs={durationMs} pb={pb} compact />}
      {call.summary && <p className="text-[13px] text-pretty">{call.summary}</p>}
      <p className="flex items-baseline justify-between gap-3 text-[13px]">
        <Link href={`/app/calls?open=${call.id}`} className="font-semibold text-link hover:underline hover:underline-offset-2">{t("openTranscript")}</Link>
        <span className="text-xs text-fg-muted">{formatDateTime(call.startedAt)}</span>
      </p>
    </section>
  );
}

function RelatedDialog({ messages }: { messages: NonNullable<Detail["dialog"]> }) {
  const tm = useTranslations("mvp");
  const te = useTranslations("enums.speaker");
  const [open, setOpen] = React.useState(messages.length <= 8);
  const list = open ? messages : messages.slice(-6);
  return (
    <section className="flex flex-col gap-1.5" data-testid="lead-dialog">
      <SectionTitle aside={messages.length > 6 && <button type="button" className="text-[13px] font-semibold text-link" onClick={() => setOpen((v) => !v)}>{open ? "−" : `+${messages.length - 6}`}</button>}>{tm("dialog")}</SectionTitle>
      <p className="-mt-1 text-xs text-fg-muted">{tm("dialogHint")}</p>
      <ol className="flex flex-col gap-1.5">
        {list.map((m) => (
          <li key={m.id} className="text-[13px] leading-5 text-pretty">
            <span className={cn("font-semibold", m.author === "ai" && "text-ai")}>{te(m.author === "ai" ? "ai" : "caller")}</span> {m.body}
          </li>
        ))}
      </ol>
    </section>
  );
}

function EventRow({ e, nameOf }: { e: LeadEvent; nameOf: (id?: string) => string | undefined }) {
  const t = useTranslations("leads");
  const te = useTranslations("enums");
  const { relativeTime } = useFormat();
  const who = e.actorKind === "ai" ? t("ai") : e.actorKind === "system" ? t("system") : nameOf(e.actorId) ?? "—";
  const name = <span className={cn("font-semibold", e.actorKind === "ai" && "text-ai")}>{who}</span>;
  const when = <span className="w-[106px] shrink-0 whitespace-nowrap text-fg-muted">{relativeTime(e.createdAt)}</span>;
  if (e.action === "comment") {
    return (
      <li className="flex gap-3 text-[13px]">
        {when}
        <div className="min-w-0 flex-1 rounded-[var(--radius-card)] bg-subtle px-3 py-2">
          {name}
          <p className="whitespace-pre-wrap leading-5">{splitMentions(e.comment ?? "").map((part, i) => part.startsWith("@") ? <span key={i} className="font-semibold text-info">{part}</span> : part)}</p>
        </div>
      </li>
    );
  }
  let detail = "";
  if (e.action === "status") {
    const before = leadEventStatus(e.before);
    const after = leadEventStatus(e.after);
    if (before && after && te.has(`leadStatus.${before}`) && te.has(`leadStatus.${after}`)) {
      detail = `${te(`leadStatus.${before}` as "leadStatus.new")} → ${te(`leadStatus.${after}` as "leadStatus.new")}${e.comment ? `: ${e.comment}` : ""}`;
    }
  }
  if (e.action === "assignee") detail = nameOf(e.after as string) ?? t("unassigned");
  return (
    <li className="flex gap-3 text-[13px]">
      {when}
      <span className="min-w-0 text-pretty">{name} {t(`events.${e.action}`)}{detail && <>: {detail}</>}</span>
    </li>
  );
}

/** Комментарий: на компьютере закреплён внизу карточки, на телефоне идёт после истории. Enter отправляет, Shift + Enter переносит строку, @ подсказывает коллег. */
function CommentBox({ leadId, members, onSent }: { leadId: string; members: MemberLite[]; onSent: () => void }) {
  const t = useTranslations("leads");
  const [text, setText] = React.useState("");
  const [pending, start] = React.useTransition();
  const mention = mentionQuery(text);
  const suggestions = mention !== undefined ? members.filter((m) => m.name.toLowerCase().startsWith(mention.toLowerCase())).slice(0, 5) : [];
  const insert = (m: MemberLite) => setText(completeMention(text, m.name.split(" ")[0]!));
  const send = () => start(async () => {
    const r = await commentLead(leadId, text);
    if (!r.ok) { toast.error(r.error); return; }
    setText(""); onSent();
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !pending) send(); }} className="relative mt-auto flex shrink-0 items-end gap-2 md:sticky md:bottom-0 md:-mx-5 md:border-t md:border-line md:bg-bg md:px-5 md:py-3">
      {suggestions.length > 0 && (
        <ul className="absolute bottom-full left-5 mb-1 w-60 rounded-[var(--radius-card)] bg-elevated p-1 shadow-[var(--shadow-pop)]">
          {suggestions.map((m) => (
            <li key={m.userId}><button type="button" className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-[13px] hover:bg-hover" onClick={() => insert(m)}><Avatar name={m.name} />{m.name}</button></li>
          ))}
        </ul>
      )}
      <Textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("commentPlaceholder")} aria-label={t("commentPlaceholder")}
        className="field-sizing-content max-h-32 min-h-9 flex-1 resize-none py-[7px]"
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (suggestions.length > 0) insert(suggestions[0]!); else if (text.trim() && !pending) send();
        }} />
      <button type="submit" disabled={!text.trim() || pending} aria-label={t("send")}
        className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors", text.trim() ? "bg-accent text-accent-fg hover:bg-accent-hover" : "bg-active text-fg-muted")}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowUp className="size-4" strokeWidth={2.25} aria-hidden />}
      </button>
    </form>
  );
}

/** Закрыть заявку: успешно — сразу, без результата — с обязательной причиной */
function CloseButton({ onWon, onLost, className }: { onWon: () => Promise<boolean>; onLost: (reason: string) => Promise<boolean>; className?: string }) {
  const t = useTranslations("leads");
  const reasons = t.raw("lostReasons") as string[];
  const [open, setOpenState] = React.useState(false);
  const [lost, setLost] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [custom, setCustom] = React.useState("");
  const value = reason === "__other" ? custom.trim() : reason;
  const setOpen = (v: boolean) => { setOpenState(v); if (!v) { setLost(false); setReason(""); setCustom(""); } };
  const item = "flex min-h-9 items-center gap-2 rounded-[8px] px-2.5 text-left text-[13px] hover:bg-hover [&_svg]:size-4 [&_svg]:text-fg-muted";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={buttonClass({ size: "lg", className: cn("justify-center pr-3", className) })}>{t("close")}<ChevronDown strokeWidth={2.25} aria-hidden /></PopoverTrigger>
      <PopoverContent align="end" className={cn("flex w-64 flex-col", lost ? "gap-2 p-3" : "p-1")}>
        {lost ? (
          <>
            <label className="text-xs text-fg-muted" htmlFor="lost-reason">{t("lostReason")}</label>
            <Select id="lost-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="" disabled>{t("lostReasonPlaceholder")}</option>
              {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
              <option value="__other">{t("lostOther")}</option>
            </Select>
            {reason === "__other" && <Textarea rows={2} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={t("lostReasonPlaceholder")} />}
            <Button variant="primary" className="justify-center" disabled={value.length < 2} onClick={async () => { if (await onLost(value)) setOpen(false); }}>{t("closeLost")}</Button>
          </>
        ) : (
          <>
            <button type="button" className={item} onClick={async () => { if (await onWon()) setOpen(false); }}><Check aria-hidden />{t("closeWon")}</button>
            <button type="button" className={item} onClick={() => setLost(true)}><Ban aria-hidden />{t("closeLost")}</button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Inline-редактирование: клик → поле → Enter сохраняет, Esc отменяет */
export function InlineText({ value, onSave, editable = true, className, placeholder, multiline }: { value: string; onSave: (v: string) => unknown; editable?: boolean; className?: string; placeholder?: string; multiline?: boolean }) {
  const [editing, setEditing] = React.useState(false);
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  const commit = () => { setEditing(false); if (v.trim() !== value) void onSave(v.trim()); };
  const empty = placeholder ? <span className="text-fg-muted">{placeholder}</span> : <Dash />;
  if (!editable) return <span className={cn("block text-[13px]", className)}>{value || empty}</span>;
  if (editing) {
    const common = {
      autoFocus: true, value: v, onBlur: commit,
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); commit(); } if (e.key === "Escape") { e.stopPropagation(); setV(value); setEditing(false); } },
      className: cn("-mx-1.5 block w-[calc(100%+12px)] rounded-[6px] border border-[var(--input-focus)] bg-bg px-[5px] py-px text-[13px] shadow-[var(--input-ring)] focus:outline-none", className),
    };
    return multiline ? <textarea rows={3} {...common} onChange={(e) => setV(e.target.value)} /> : <input {...common} onChange={(e) => setV(e.target.value)} />;
  }
  return (
    <button type="button" onClick={() => setEditing(true)} className={cn("-mx-1.5 block w-[calc(100%+12px)] rounded-[6px] px-1.5 py-0.5 text-left text-[13px] hover:bg-hover", className)}>
      {value || empty}
    </button>
  );
}

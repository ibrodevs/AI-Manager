"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, BookPlus, ChevronDown, ChevronUp, Phone, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { Button, Dash, ErrorState, Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger, Pill, SearchInput, SectionTitle, Skeleton, Tag, buttonClass, cn, toast } from "@all/ui";
import type { CallDetail, CallToolCall, CallTurn } from "@all/types";
import { fetchCall, fetchLead } from "@/lib/read";
import { useCallRecording } from "@/lib/use-call-recording";
import { rateCall } from "@/lib/actions";
import { formatMs, formatPhone } from "@/lib/format";
import { admitsGap } from "@/lib/text-patterns";
import { useFormat } from "@/lib/use-format";
import { CallPlayer, useCallPlayback, useTranscript, type Playback } from "./call-player";
import { OutcomePill } from "./calls-view";
import { CreateLeadSheet } from "../leads/create-lead-sheet";
import { LeadStatusPill } from "../leads/lead-status";

export function CallCard({ id, branchName, onClose, onNav, onChanged }: { id: string; branchName?: (id?: string) => string | undefined; onClose: () => void; onNav: (d: 1 | -1) => void; onChanged: (c: Partial<CallDetail> & { id: string }) => void }) {
  const [data, setData] = React.useState<CallDetail | null | undefined>(undefined);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(() => {
    setError(false);
    fetchCall(id).then(setData).catch(() => setError(true));
  }, [id]);
  React.useEffect(load, [load]);
  const t = useTranslations("common");

  if (error) return <ErrorState title={t("errorTitle")} retry={load} retryLabel={t("retry")} />;
  if (data === undefined) return <div className="flex flex-col gap-3 p-5"><Skeleton className="h-7 w-1/2" /><Skeleton className="h-9" /><Skeleton className="h-28" /><Skeleton className="h-48" /></div>;
  if (data === null) return <ErrorState title={t("notFound")} />;
  return <CallCardBody call={data} branch={branchName?.(data.branchId)} onClose={onClose} onNav={onNav} onChanged={(p) => { setData({ ...data, ...p }); onChanged({ id: data.id, ...p }); }} />;
}

const round = "inline-flex size-[30px] shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg max-md:size-10";

/** Верх любой карточки: слева что это, справа соседние записи и закрыть. На телефоне закрытие — стрелка «назад» слева. */
export function CardNav({ children, onNav, onClose }: { children: React.ReactNode; onNav?: (d: 1 | -1) => void; onClose: () => void }) {
  const t = useTranslations("common");
  return (
    <div className="-mr-2 flex items-center gap-0.5 max-md:-ml-2.5">
      <button type="button" onClick={onClose} aria-label={t("back")} className={cn(round, "text-fg md:hidden")}><ArrowLeft className="size-5" /></button>
      <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-fg-muted">{children}</div>
      {onNav && <>
        <button type="button" onClick={() => onNav(-1)} aria-label={t("prevRecord")} title="K" className={round}><ChevronUp className="size-4" /></button>
        <button type="button" onClick={() => onNav(1)} aria-label={t("nextRecord")} title="J" className={round}><ChevronDown className="size-4" /></button>
      </>}
      <button type="button" onClick={onClose} aria-label={t("closeCard")} title="Esc" className={cn(round, "max-md:hidden")}><X className="size-4" /></button>
    </div>
  );
}

function CallCardBody({ call, branch, onClose, onNav, onChanged }: { call: CallDetail; branch?: string; onClose: () => void; onNav: (d: 1 | -1) => void; onChanged: (p: Partial<CallDetail>) => void }) {
  const t = useTranslations("calls");
  const te = useTranslations("enums");
  const { formatDateTime } = useFormat();
  const durationMs = call.turns.length ? (call.turns.at(-1)!.endMs + 500) : call.durationS * 1000;
  const recording = useCallRecording(call.id, call.recordingStatus);
  const pb = useCallPlayback(durationMs, recording.url);
  const { onPlaybackError } = recording;
  React.useEffect(() => { if (pb.error === "load") onPlaybackError(); }, [pb.error, onPlaybackError]);
  const [leadOpen, setLeadOpen] = React.useState(false);
  const latencies = call.turns.map((x) => x.latencyMs).filter((x): x is number => x != null);
  const sec = (ms: number) => (ms / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const lastCallerQuestion = [...call.turns].reverse().find((x) => x.speaker === "caller" && x.text.includes("?"))?.text ?? call.turns.find((x) => x.speaker === "caller")?.text ?? "";
  const aiDidntKnow = call.flags.includes("unanswered") || call.turns.some((x) => x.speaker === "ai" && admitsGap(x.text));
  const name = call.contactName || (formatPhone(call.caller) || t(call.flags.includes("web_test") ? "browserTest" : "hiddenNumber"));

  const rate = async (r: -1 | 1, reason?: string) => {
    const prev = { rating: call.rating, ratingReason: call.ratingReason };
    onChanged({ rating: r, ratingReason: reason });
    const res = await rateCall(call.id, r, reason);
    if (!res.ok) { onChanged(prev); toast.error(res.error); } else toast(t("rated"));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3 border-b border-line px-5 pb-4 pt-3 max-md:px-4">
        <CardNav onNav={onNav} onClose={onClose}>
          <OutcomePill outcome={call.outcome} />
          {call.type && <span className={cn("truncate", call.type === "complaint" && "font-semibold text-danger")}>{te(`callType.${call.type}`)}</span>}
        </CardNav>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-display text-[22px] font-bold leading-[27px] tracking-[-0.03em] text-balance">
            {call.contactId ? <Link href={`/app/contacts?open=${call.contactId}`} className="hover:underline hover:decoration-2 hover:underline-offset-4">{name}</Link> : name}
          </h2>
          <p className="text-[13px] text-fg-muted">
            {call.contactName && <><span className="font-mono text-xs">{formatPhone(call.caller)}</span> · </>}{formatDateTime(call.startedAt)}{branch && <> · {branch}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {call.caller && <a href={`tel:${call.caller}`} className={buttonClass({ variant: "primary", size: "lg", className: "flex-1 justify-center max-md:px-3" })}><Phone aria-hidden className="max-md:hidden" />{t("callbackAction")}</a>}
          <Button size="lg" className="max-md:px-3.5" onClick={() => setLeadOpen(true)}>{t("createLead")}</Button>
          <button type="button" onClick={() => rate(1)} aria-label={t("rateGood")} title={t("rateGood")} aria-pressed={call.rating === 1}
            className={buttonClass({ size: "icon", className: cn("size-9", call.rating === 1 && "border-transparent bg-success-solid text-success-solid-fg hover:bg-success-solid") })}><ThumbsUp aria-hidden /></button>
          <Menu>
            <MenuTrigger aria-label={call.rating === -1 && call.ratingReason ? `${t("rateBad")}: ${call.ratingReason}` : t("rateBad")} title={call.rating === -1 ? call.ratingReason : t("rateBad")}
              className={buttonClass({ size: "icon", className: cn("size-9", call.rating === -1 && "border-transparent bg-danger-solid text-danger-solid-fg hover:bg-danger-solid") })}><ThumbsDown aria-hidden /></MenuTrigger>
            <MenuContent>
              <MenuLabel>{t("rateReason")}</MenuLabel>
              {(["wrong_price", "misunderstood", "rude", "slow"] as const).map((r) => (
                <MenuItem key={r} onSelect={() => rate(-1, t(`reasons.${r}`))}>{t(`reasons.${r}`)}</MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <section aria-label={t("recordingTitle")} className="flex flex-col gap-2.5 border-b border-line bg-subtle px-5 py-4 max-md:px-4">
          {call.turns.length || recording.url
            ? <CallPlayer turns={call.turns} durationMs={durationMs} pb={pb} callerName={call.contactName} />
            : <p className="text-[13px] text-fg-muted">{call.outcome === "missed" ? t("missedNoAudio") : t("noAudio")}</p>}
          {recording.note && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-fg-muted" role="status" data-testid="recording-note">
              {t(`recording.${recording.note}`)}
              {recording.canRetry && <button type="button" onClick={recording.reload} className="font-semibold text-link underline-offset-2 hover:underline">{t("recording.retry")}</button>}
            </p>
          )}
        </section>

        <div className="flex flex-col gap-3.5 px-5 py-4 max-md:px-4">
          {call.summary && <p className="text-sm leading-[21px] text-pretty">{call.summary}</p>}
          {call.flags.length > 0 && <div className="flex flex-wrap gap-1.5">{call.flags.map((f) => <Tag key={f} tone="warning">{te(`callFlag.${f}`)}</Tag>)}</div>}
          {aiDidntKnow && (
            <Link href={`/app/knowledge/faq?new=${encodeURIComponent(lastCallerQuestion)}`} className={buttonClass({ variant: "ai", className: "w-fit" })}>
              <BookPlus aria-hidden />{t("addToKb")}
            </Link>
          )}
          {call.leadIds.map((id) => <LeadLink key={id} id={id} />)}
          {call.turns.length ? <CallTranscript turns={call.turns} tools={call.toolCalls} pb={pb} callerName={call.contactName} /> : <><SectionTitle>{t("transcript")}</SectionTitle><Dash /></>}
        </div>
      </div>
      {(latencies.length > 0 || call.kbVersion) && (
        <footer className="flex shrink-0 flex-wrap justify-between gap-x-3 border-t border-line px-5 py-2.5 text-xs text-fg-muted max-md:hidden">
          <span>{latencies.length > 0 && t("replyTime", { avg: sec(latencies.reduce((s, x) => s + x, 0) / latencies.length), max: sec(Math.max(...latencies)) })}</span>
          {call.kbVersion && <span>{t("kbVersionShort", { version: call.kbVersion })}</span>}
        </footer>
      )}
      <CreateLeadSheet open={leadOpen} onOpenChange={setLeadOpen} defaults={{ phone: call.caller, name: call.contactName, sourceCallId: call.id, title: call.summary?.split(".")[0] }} />
    </div>
  );
}

/** Заявка, которая появилась из звонка: в самом звонке есть только её id */
function LeadLink({ id }: { id: string }) {
  const [lead, setLead] = React.useState<NonNullable<Awaited<ReturnType<typeof fetchLead>>>["lead"] | null>();
  React.useEffect(() => {
    let stale = false;
    fetchLead(id).then((d) => { if (!stale) setLead(d?.lead ?? null); }).catch(() => { if (!stale) setLead(null); });
    return () => { stale = true; };
  }, [id]);
  if (lead === undefined) return <Skeleton className="h-[42px] rounded-[var(--radius-card)]" />;
  if (lead === null) return null;
  return (
    <Link href={`/app/leads?open=${id}`} className="flex min-h-[42px] items-center gap-2.5 rounded-[var(--radius-card)] border border-line px-3.5 py-2 transition-colors hover:border-line-strong hover:bg-hover">
      <span className="font-mono text-xs text-fg-muted">#{lead.number}</span>
      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{lead.title}</span>
      <LeadStatusPill status={lead.status} />
    </Link>
  );
}

/** Расшифровка вместе с тем, что AI делал по ходу разговора: клик по реплике перематывает запись */
function CallTranscript({ turns, tools, pb, callerName }: { turns: CallTurn[]; tools: CallToolCall[]; pb: Playback; callerName?: string }) {
  const t = useTranslations("calls");
  const te = useTranslations("enums.speaker");
  const { q, setQ, listRef, currentSeq, highlight, visible } = useTranscript(turns, pb);
  const rows = [
    ...visible.map((turn) => ({ at: turn.startMs, turn, tool: undefined })),
    ...(q.trim() ? [] : tools.map((tool) => ({ at: tool.atMs, turn: undefined, tool }))),
  ].sort((a, b) => a.at - b.at);
  const who = { ai: te("ai"), operator: te("operator"), caller: callerName?.split(" ")[0] ?? te("caller") };
  return (
    <section className="@container flex flex-col gap-1.5">
      <SectionTitle aside={<SearchInput compact value={q} onChange={setQ} placeholder={t("searchTranscript")} className="w-52" />}>{t("transcript")}</SectionTitle>
      <ol ref={listRef} className="-mx-2.5 flex flex-col">
        {rows.map(({ turn: x, tool, at }) => x ? (
          <li key={`t${x.seq}`} data-seq={x.seq}>
            <button type="button" onClick={() => pb.seek(x.startMs)} aria-current={x.seq === currentSeq ? "true" : undefined}
              className={cn("flex w-full gap-3 rounded-[var(--radius-ui)] px-2.5 py-1.5 text-left text-[13px] leading-5 hover:bg-hover", x.seq === currentSeq && "bg-selected hover:bg-selected")}>
              <span className="w-[34px] shrink-0 font-mono text-xs leading-5 text-fg-muted">{formatMs(x.startMs)}</span>
              <span className="min-w-0 text-pretty">
                <span className={cn("font-semibold", x.speaker === "ai" ? "text-[var(--speaker-ai-text)]" : x.speaker === "operator" ? "text-[var(--speaker-operator-text)]" : "text-[var(--speaker-caller-text)]")}>{who[x.speaker]}</span> {highlight(x.text)}
                {x.interrupted && <Tag tone="warning" className="ml-1.5 h-5">{t("interrupted")}</Tag>}
              </span>
            </button>
          </li>
        ) : (
          <li key={`c${at}_${tool!.name}`} className="flex gap-3 px-2.5 py-1">
            <span className="w-[34px] shrink-0 font-mono text-xs leading-[22px] text-fg-muted">{formatMs(at)}</span>
            <span className="min-w-0 flex-1"><Pill tone={tool!.status === "ok" ? "ai" : "warning"}>{toolText(tool!, t)}</Pill></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Что AI сделал по ходу разговора, одной строкой */
function toolText(tc: CallToolCall, t: ReturnType<typeof useTranslations<"calls">>): string {
  const a = tc.arguments as Record<string, string>;
  const result = tc.result as { found?: boolean; status?: string; leadNumber?: number } | undefined;
  switch (tc.name) {
    case "search_kb": return `${t(result?.found === false ? "tool.kbMiss" : "tool.kbHit")}${a.query ? `: ${a.query}` : ""}`;
    case "get_service": return t(result?.found === false ? "tool.priceMiss" : "tool.priceHit");
    case "get_hours": return t("tool.hours");
    case "create_lead": return tc.status !== "ok" ? t("tool.leadFail") : result?.leadNumber ? t("tool.leadOkNumber", { number: result.leadNumber }) : t("tool.leadOk");
    case "transfer_to_human": return result?.status === "transfer_requested" ? t("tool.transferAsked") : result?.status === "no_target" ? t("tool.transferNoTarget") : a.target ? t("tool.transferTo", { target: a.target }) : t("tool.transfer");
    case "end_call": return t("tool.ended");
    default: return `${tc.name}: ${tc.status}`;
  }
}

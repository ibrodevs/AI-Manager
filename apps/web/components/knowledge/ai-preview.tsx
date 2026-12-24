"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowUp, PhoneCall, RotateCcw, ShieldCheck } from "lucide-react";
import { Button, Tabs, buttonClass, cn } from "@all/ui";
import type { DialogState, EngineReply } from "@all/dialog";
import { runQuestionCheck, testChat } from "@/lib/actions";

interface CheckRow { question: string; answer: string; source: string; cannot: boolean; field: string }
interface Msg { role: "user" | "ai"; text: string; meta?: EngineReply }

/** «Как ответит AI»: тестовый чат по ЧЕРНОВИКУ и проверка 30 вопросами */
export function AiPreview({ onGoToField }: { onGoToField: (field: string) => void }) {
  const t = useTranslations("knowledge");
  const [tab, setTab] = React.useState("chat");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-1.5 pt-3">
        <h2 className="font-display text-[17px] font-bold leading-6 tracking-[-0.03em]">{t("testTitle")}</h2>
        <Link href="/app/assistant?test=1" className={buttonClass({ size: "sm" })}><PhoneCall aria-hidden />{t("testCall")}</Link>
      </div>
      <div className="shrink-0 px-3 pb-2">
        <Tabs value={tab} onValueChange={setTab} items={[{ value: "chat", label: t("testChat") }, { value: "check", label: t("testCheck") }]} />
      </div>
      {tab === "chat" ? <TestChat /> : <QuestionCheck onGoToField={onGoToField} />}
    </div>
  );
}

function TestChat() {
  const t = useTranslations("knowledge");
  const [msgs, setMsgs] = React.useState<Msg[]>([{ role: "ai", text: "Здравствуйте! Я отвечу так, как ответит ассистент по текущему черновику анкеты." }]);
  const [state, setState] = React.useState<DialogState | undefined>();
  const [text, setText] = React.useState("");
  const [pending, start] = React.useTransition();
  const end = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const send = (value = text) => {
    const v = value.trim();
    if (!v) return;
    setText("");
    setMsgs((m) => [...m, { role: "user", text: v }]);
    start(async () => {
      const r = await testChat(v, state);
      if (!r.ok) { setMsgs((m) => [...m, { role: "ai", text: r.error }]); return; }
      setState(r.data!.state);
      setMsgs((m) => [...m, { role: "ai", text: r.data!.text, meta: r.data }]);
    });
  };
  const samples = ["Сколько стоит замена масла?", "До скольки работаете в субботу?", "Вы робот?", "Хочу записаться на диагностику"];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="shrink-0 border-t border-line px-4 pt-3 text-xs text-fg-muted">{t("testDraftNote")}</p>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ul className="flex flex-col gap-2">
          {msgs.map((m, i) => (
            <li key={i} className={cn("flex flex-col gap-1", m.role === "user" ? "items-start" : "items-end")}>
              <span className={cn("max-w-[88%] px-3.5 py-2 text-[13px] leading-5", m.role === "user" ? "rounded-[16px_16px_16px_6px] bg-active" : "rounded-[16px_16px_6px_16px] bg-ai-bg")}>{m.text}</span>
              {m.meta && (
                <span className="flex max-w-[88%] flex-wrap justify-end gap-1 text-[11px] leading-4 text-fg-muted">
                  {m.meta.toolCalls.map((tc, j) => <span key={j} className={cn("rounded-full border border-line px-1.5 font-mono", tc.status === "rejected" && "border-danger text-danger")}>{tc.name}</span>)}
                  {m.meta.sources[0] && <span>· {m.meta.sources[0].source}</span>}
                  {m.meta.guard.length > 0 && <span className="flex items-center gap-0.5 text-warning"><ShieldCheck className="size-3" />охрана: {m.meta.guard.join(", ")}</span>}
                  {m.meta.handoff && <span className="text-warning">→ передача человеку</span>}
                </span>
              )}
            </li>
          ))}
          {pending && <li className="self-end text-xs font-semibold text-ai">…</li>}
        </ul>
        <div ref={end} />
      </div>
      {msgs.length < 2 && (
        <div className="flex shrink-0 flex-wrap gap-1.5 px-4 pb-3">
          {samples.map((s) => <button key={s} type="button" onClick={() => send(s)} className="h-7 rounded-full border border-line px-2.5 text-xs text-fg-secondary hover:border-line-strong hover:bg-hover hover:text-fg">{s}</button>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex shrink-0 items-center gap-1.5 border-t border-line px-3 py-2.5">
        <button type="button" onClick={() => { setMsgs(msgs.slice(0, 1)); setState(undefined); }} aria-label="Сначала" title="Сначала" className="inline-flex size-[34px] shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg"><RotateCcw className="size-4" /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("testPh")} className="h-[34px] min-w-0 flex-1 rounded-[var(--radius-ui)] border border-[var(--border-input)] bg-bg px-3 text-[13px] placeholder:text-fg-muted focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none" />
        <Button type="submit" size="icon" variant="primary" aria-label="Отправить" disabled={!text.trim()} className={cn(!text.trim() && "bg-active text-fg-muted opacity-100!")}><ArrowUp strokeWidth={2.25} /></Button>
      </form>
    </div>
  );
}

function QuestionCheck({ onGoToField }: { onGoToField: (field: string) => void }) {
  const t = useTranslations("knowledge");
  const [rows, setRows] = React.useState<CheckRow[]>();
  const [pending, start] = React.useTransition();
  const run = () => start(async () => { const r = await runQuestionCheck(); if (r.ok) setRows(r.data); });
  const ok = rows?.filter((r) => !r.cannot).length ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2.5 border-t border-line px-4 py-3">
        <Button size="sm" variant="primary" loading={pending} onClick={run}>{t("checkRun")}</Button>
        {rows && <span className="text-xs tabular-nums text-fg-muted">{t("checkOk", { ok, total: rows.length })}</span>}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {rows && [...rows].sort((a, b) => Number(b.cannot) - Number(a.cannot)).map((r) => (
          <li key={r.question} className="border-t border-line px-4 py-2.5">
            <p className="text-[13px] font-semibold">{r.question}</p>
            <p className={cn("text-[13px] leading-[18px] text-pretty", r.cannot ? "text-fg-muted" : "text-fg-secondary")}>{r.answer}</p>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {r.cannot ? <span className="rounded-full bg-warning-bg px-2 font-semibold leading-5 text-warning">{t("checkCannot")}</span> : <span className="text-fg-muted">{r.source}</span>}
              {r.cannot && <button onClick={() => onGoToField(r.field)} className="font-semibold text-link hover:underline hover:underline-offset-2">{t("goToField")}</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

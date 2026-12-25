"use client";
import * as React from "react";
import { Dialog } from "radix-ui";
import { PhoneCall, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CallTurn } from "@all/types";
import { cn } from "@all/ui";
import type { DemoRecordingData } from "@/lib/demo-recordings";
import { detectDemoRole, isDemoRoleSelection, type DemoRole, type DialogState } from "@all/dialog";
import { demoChat } from "@/lib/actions";
import { TestCall, type SendFn } from "../assistant/test-call";
import { RecordingPlayer, Transcript, useCallPlayback } from "../calls/call-player";

/** «Позвонить из браузера» на лендинге: клиент сначала выбирает демо-роль. */
export function BrowserCallButton({ label, className }: { label: string; className?: string }) {
  const t = useTranslations("landing");
  const tc = useTranslations("common");
  const [open, setOpen] = React.useState(false);
  // Публичное демо без входа: локальный движок по демо-анкете, состояние диалога — в браузере, в базу ничего не пишется
  const state = React.useRef<DialogState | undefined>(undefined);
  const role = React.useRef<DemoRole | undefined>(undefined);
  const send = React.useCallback<SendFn>(async ({ conversationId, message }) => {
    if (!conversationId) {
      state.current = undefined;
      role.current = undefined;
    }
    const nextRole = detectDemoRole(message);
    const r = await demoChat(message, state.current, role.current);
    if (!r.ok) return r;
    if (nextRole && isDemoRoleSelection(message)) role.current = nextRole;
    state.current = r.data!.state;
    return { ok: true, data: { conversationId: "public-demo", text: r.data!.text, engine: "offline", tools: r.data!.toolCalls.map((x) => x.name) } };
  }, []);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={className}><PhoneCall className="size-4" />{label}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#1c2840]/30" />
        <Dialog.Content className="landing fixed inset-y-4 right-4 z-50 flex w-[420px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[14px] border border-line shadow-[var(--shadow-raised)] [&_button]:rounded-[10px] [&_input]:rounded-[10px]">
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <Dialog.Close className="absolute right-3 top-2.5 z-10 inline-flex size-7 items-center justify-center text-fg-muted hover:bg-hover hover:text-fg" aria-label={tc("close")}><X className="size-4" /></Dialog.Close>
          <p className="px-3 pb-2 pr-12 pt-3.5 text-xs text-fg-muted">{t("browserDemoDisclosure")}</p>
          <TestCall look="public" title={t("demoRoleTitle")} send={send} greeting={t("demoRoleGreeting")} activeHint={t("browserDemoActiveHint")} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** На тёмных публичных страницах — стекло, на лендинге (.landing) — белая карточка на токенах. */
const RECORDING_TONE = {
  dark: {
    card: "gap-4 rounded-[24px] border-white/10 bg-[rgba(212,212,212,0.08)] p-5 backdrop-blur-sm sm:p-6",
    meta: "text-white/50", title: "font-medium text-[#ededed]", chip: "rounded-full px-3",
    ai: "bg-violet-400/15 text-violet-300", caller: "bg-teal-400/15 text-teal-300",
    replay: "text-white/65 hover:text-white", note: "border-white/10 text-white/50",
  },
  light: {
    card: "gap-4 rounded-[14px] border-line bg-bg p-5 shadow-[var(--shadow-card)] sm:p-6 [&_input]:rounded-[10px] [&_[data-playback-status]_button]:rounded-[7px]",
    meta: "text-fg-muted", title: "font-semibold text-fg", chip: "rounded-[7px] px-2",
    ai: "bg-[#e4edff] text-[#1d5fd9]", caller: "bg-subtle text-fg-secondary",
    replay: "text-fg-muted hover:text-fg", note: "border-line text-fg-muted",
  },
};

/** Static simulations have no CRM side effects. BrowserCallButton is a separate experience. */
export function DemoRecording({ tone = "dark", ...props }: { tone?: keyof typeof RECORDING_TONE } & ({ recording: DemoRecordingData } | { title: string; role: string; turns: CallTurn[] })) {
  const te = useTranslations("enums.speaker");
  const recording = "recording" in props ? props.recording : {
    title: props.title, industry: props.role, company: "", audio: undefined,
    participants: { ai: { name: "AI" }, caller: { name: te("caller") } }, lines: props.turns,
  };
  const { title, industry, company, participants, lines, audio } = recording;
  const t = useTranslations("landing");
  const pb = useCallPlayback(audio?.durationMs ?? 0, audio?.audioUrl);
  const titleId = React.useId();
  const c = RECORDING_TONE[tone];
  return (
    <article data-testid="demo-recording" aria-labelledby={titleId} className={cn("flex min-w-0 flex-col border", c.card)}>
      <div>
        <p className={cn("mb-2 text-xs", c.meta)}>{industry} · {company} · RU</p>
        <h4 id={titleId} className={cn("font-display text-[20px] leading-tight tracking-[-0.01em]", c.title)}>{title}</h4>
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        <span className={cn("py-1", c.chip, c.ai)}>{participants.ai.name} · {t("aiManager")}</span>
        <span className={cn("py-1", c.chip, c.caller)}>{participants.caller.name} · {t("demoClient")}</span>
      </div>
      <RecordingPlayer turns={audio?.turns ?? []} pb={pb} />
      <button type="button" disabled={!audio || pb.status !== "ready"} onClick={() => { pb.seek(0); pb.setPlaying(true); }} className={cn("w-fit text-xs underline underline-offset-4 focus-visible:outline-2 disabled:hidden", c.replay)}>{t("replay")}</button>
      <div className="max-h-64 overflow-y-auto overscroll-contain">
        {audio ? <Transcript turns={audio.turns} pb={pb} /> : <ol className="flex flex-col gap-3">{lines.map((line) => <li key={line.seq} className="text-[13px] leading-5"><span className={line.speaker === "ai" ? "text-[var(--speaker-ai-text)]" : "text-[var(--speaker-caller-text)]"}>{line.speaker === "ai" ? participants.ai.name : participants.caller.name}: </span>{line.text}</li>)}</ol>}
      </div>
      <p className={cn("mt-auto border-t pt-3 text-[11px] leading-5", c.note)}>{audio ? t("simulationDisclosure") : t("simulationPending")}<br />{t("simulationNoCrm")}</p>
    </article>
  );
}

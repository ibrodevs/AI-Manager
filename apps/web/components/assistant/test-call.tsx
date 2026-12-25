"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Bot, Cpu, ExternalLink, Mic, MicOff, PhoneCall, PhoneOff, RotateCcw, Send, Square } from "lucide-react";
import { Button, Tooltip, cn } from "@all/ui";
import { assistantMessage, type AssistantReply, type Result } from "@/lib/actions";
import { createTurnTracker, sendTurn } from "@/lib/ai/turn-id";
import { textForSpeech, waitForRussianVoice } from "@/lib/speech-output";
import { confirmsPhone, expectsPhoneFromAssistant, isPhoneDictation, prepareSpeech, updateRecognitionDraft, recognitionDraftText, NORMAL_SPEECH_PAUSE_MS, PHONE_SPEECH_PAUSE_MS } from "@/lib/voice-input";

interface Turn { speaker: "ai" | "caller"; text: string; latencyMs?: number; tools?: string[]; lead?: AssistantReply["lead"]; engine?: AssistantReply["engine"]; error?: boolean }

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  start: () => void; stop: () => void; abort: () => void;
  onstart: (() => void) | null; onaudiostart: (() => void) | null;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};
type MicState = "off" | "starting" | "listening" | "denied" | "missing" | "unsupported" | "error";
type Phase = "idle" | "thinking" | "speaking";

/** Фразы-примеры. В ky.json они тоже по-русски: браузер распознаёт русскую речь, и встроенный движок отвечает только по-русски */
const SAMPLES = ["price", "booking", "contact", "hours"] as const;

/** Кабинет — общий стиль панелей. Публичные страницы (лендинг, демо) держат свой вид. */
const LOOK = {
  cabinet: {
    head: "flex-wrap gap-y-1.5 px-4 pb-2.5 pt-3", title: "basis-full max-lg:hidden font-display text-[17px] font-bold leading-6 tracking-[-0.03em]", controls: "px-4 pb-4 pt-1", note: "text-pretty text-fg-muted",
    body: "px-4 py-3.5", section: "mb-2 font-display text-[15px] font-bold leading-5 tracking-[-0.02em]", row: "grid-cols-[28px_1fr]", ai: "font-bold text-ai", you: "font-semibold text-fg", small: "text-[11px] text-fg-muted",
    composer: "items-center px-3 py-2.5", input: "h-[34px] rounded-[var(--radius-ui)] border-[var(--border-input)] placeholder:text-fg-muted focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)]",
    end: "max-sm:px-3", mic: "max-sm:px-3", icon: "", send: "", badge: "max-w-full",
  },
  public: {
    head: "h-11 border-b border-line px-3", title: "text-[13px] font-medium", controls: "p-3", note: "text-fg-faint",
    body: "px-3 py-2", section: "mb-2 text-xs uppercase tracking-[0.06em] text-fg-muted", row: "grid-cols-[40px_1fr]", ai: "font-medium text-fg", you: "text-fg-muted", small: "text-[10px] text-fg-faint",
    composer: "p-2", input: "h-8 rounded-full border-line focus:border-fg-muted",
    end: "", mic: "px-3", icon: "w-8", send: "size-8", badge: "max-w-[62%]",
  },
} as const;

/**
 * «Протестировать AI»: браузерное голосовое демо с текстовым fallback.
 * Речь → Web Speech API (распознавание) → серверный ход диалога (LLM или локальный движок) → озвучка speechSynthesis.
 * Полудуплекс: пока AI говорит, микрофон на паузе, чтобы ассистент не слышал сам себя.
 * Это не телефония: звонок не идёт через SIP, соединения с оператором нет.
 */
export type SendFn = (input: { conversationId?: string; message: string; channel: "voice" | "chat"; turnId?: string }) => Promise<Result<AssistantReply>>;

export function TestCall({ greeting, autoStart, voiceRate = 0.92, title, engine = { llm: false, mock: false }, send = assistantMessage, activeHint, look = "cabinet", onLive }: {
  greeting: string; autoStart?: boolean; voiceRate?: number; title?: string;
  engine?: { llm: boolean; model?: string; mock: boolean; pending?: boolean };
  /** Обработчик хода; по умолчанию — серверный диалог кабинета с записью заявки в базу */
  send?: SendFn;
  /** Public demos can describe their own limits instead of promising a CRM write. */
  activeHint?: string;
  look?: keyof typeof LOOK;
  /** Разговор начался или закончился: на телефоне это видно и на свёрнутой панели */
  onLive?: (live: boolean) => void;
}) {
  const c = LOOK[look];
  const t = useTranslations("assistant");
  const [active, setActive] = React.useState(false);
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [interim, setInterim] = React.useState("");
  const [phonePending, setPhonePending] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [mic, setMic] = React.useState<MicState>("off");
  const [ttsUnavailable, setTtsUnavailable] = React.useState(false);
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [lastEngine, setLastEngine] = React.useState<{ engine: AssistantReply["engine"]; model?: string; mock?: boolean } | null>(null);
  const conv = React.useRef<string | undefined>(undefined);
  const rec = React.useRef<Recognition | null>(null);
  const voiceOn = React.useRef(false);
  const busy = React.useRef(false);
  const sessionKey = React.useRef(0);
  const speechKey = React.useRef(0);
  const expectingPhone = React.useRef(false);
  const speechBuffer = React.useRef("");
  const speechInterim = React.useRef("");
  const speechTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = React.useRef<Phase>("idle");
  React.useEffect(() => { phaseRef.current = phase; }, [phase]);
  const end = React.useRef<HTMLDivElement>(null);
  // В кабинете панель стоит рядом с формой: двигаем только расшифровку, а не весь экран
  React.useEffect(() => { end.current?.scrollIntoView({ block: look === "cabinet" ? "nearest" : "end" }); }, [turns, interim, phase, look]);
  React.useEffect(() => { onLive?.(active); }, [active, onLive]);

  const setCallPhase = React.useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearSpeechTimer = React.useCallback(() => {
    if (speechTimer.current) clearTimeout(speechTimer.current);
    speechTimer.current = null;
  }, []);
  const clearVoiceBuffer = React.useCallback(() => {
    clearSpeechTimer();
    speechBuffer.current = "";
    speechInterim.current = "";
    setInterim("");
    setPhonePending(false);
  }, [clearSpeechTimer]);
  const pauseMic = () => { try { rec.current?.abort(); } catch { /* уже остановлен */ } };
  const resumeMic = React.useCallback(() => {
    if (!voiceOn.current || !rec.current || busy.current || phaseRef.current !== "idle") return;
    setMic("starting");
    try { rec.current.start(); } catch (error) {
      if (error instanceof DOMException && error.name === "InvalidStateError") setMic("listening");
      else { voiceOn.current = false; setMic("error"); }
    }
  }, []);

  const speak = React.useCallback((text: string) => {
    if (typeof window === "undefined" || !voiceOn.current) {
      setCallPhase("idle"); resumeMic(); return;
    }
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setTtsUnavailable(true);
      setCallPhase("idle"); resumeMic(); return;
    }
    // An onend from cancel() must never reopen the mic over new AI speech.
    const generation = ++speechKey.current;
    const synth = window.speechSynthesis;
    synth.cancel();
    pauseMic();
    setCallPhase("speaking");
    const done = () => {
      if (generation !== speechKey.current || !voiceOn.current) return;
      setCallPhase("idle"); resumeMic();
    };
    void waitForRussianVoice(synth).then((voice) => {
      if (generation !== speechKey.current || !voiceOn.current) return;
      if (!voice) { setTtsUnavailable(true); done(); return; }
      const spoken = textForSpeech(text);
      if (!spoken) { done(); return; }
      const u = new SpeechSynthesisUtterance(spoken);
      u.lang = "ru-RU";
      u.voice = voice;
      u.rate = voiceRate;
      u.onend = done;
      u.onerror = () => { setTtsUnavailable(true); done(); };
      setTtsUnavailable(false);
      try { synth.speak(u); } catch { setTtsUnavailable(true); done(); }
    }).catch(() => { setTtsUnavailable(true); done(); });
  }, [voiceRate, resumeMic, setCallPhase]);

  const turnTracker = React.useRef(createTurnTracker());
  const reply = React.useCallback(async (text: string, channel: "voice" | "chat", displayText = text) => {
    if (busy.current || !text.trim()) return;
    const currentSession = sessionKey.current;
    busy.current = true;
    clearVoiceBuffer();
    pauseMic();
    setTurns((ts) => [...ts, { speaker: "caller", text: displayText }]);
    setCallPhase("thinking");
    const t0 = performance.now();
    try {
      // Same text after a network error reuses its turnId (see lib/ai/turn-id.ts).
      const r = await sendTurn(turnTracker.current, (turn) => send({ conversationId: conv.current, channel, ...turn }), text);
      // A stopped/restarted call must ignore late server responses.
      if (currentSession !== sessionKey.current) return;
      const latency = Math.round(performance.now() - t0);
      if (!r.ok) {
        setTurns((ts) => [...ts, { speaker: "ai", text: r.error, error: true }]);
        setCallPhase("idle");
        resumeMic();
        return;
      }
      const d = r.data!;
      conv.current = d.conversationId;
      expectingPhone.current = expectsPhoneFromAssistant(d.text);
      setLastEngine({ engine: d.engine, model: d.model, mock: d.mock });
      setTurns((ts) => [...ts, { speaker: "ai", text: d.text, latencyMs: latency, tools: d.tools, lead: d.lead, engine: d.engine }]);
      if (voiceOn.current) speak(d.text); else setCallPhase("idle");
    } catch {
      if (currentSession !== sessionKey.current) return;
      setTurns((ts) => [...ts, { speaker: "ai", text: t("offline"), error: true }]);
      setCallPhase("idle"); resumeMic();
    } finally {
      if (currentSession === sessionKey.current) {
        busy.current = false;
        // Resume only after releasing the busy guard; otherwise a rejected
        // LLM request can leave the mic silently stopped for the whole call.
        if (voiceOn.current && phaseRef.current === "idle") resumeMic();
      }
    }
  }, [speak, resumeMic, send, setCallPhase, clearVoiceBuffer, t]);

  // SpeechRecognition often finalizes "+996", "700", "123", "456" separately.
  // Accumulate all fragments, wait for silence, and send only after a valid phone.
  const flushVoiceBuffer = React.useCallback(() => {
    speechTimer.current = null;
    if (!voiceOn.current || busy.current || phaseRef.current !== "idle") return;
    const spoken = speechBuffer.current;
    const prepared = prepareSpeech(spoken, expectingPhone.current);
    if (!prepared.ready) {
      // No number is lost on pauses. Further recognition results append here.
      speechBuffer.current = prepared.text;
      setPhonePending(true);
      setInterim(prepared.text);
      if (!prepared.text) clearVoiceBuffer();
      return;
    }
    clearVoiceBuffer();
    void reply(prepared.text, "voice");
  }, [clearVoiceBuffer, reply]);

  const scheduleSpeech = React.useCallback(() => {
    clearSpeechTimer();
    if (!speechBuffer.current.trim()) return;
    setPhonePending(false);
    const phone = isPhoneDictation(speechBuffer.current, expectingPhone.current);
    const pause = phone && confirmsPhone(speechBuffer.current) ? 700 : phone ? PHONE_SPEECH_PAUSE_MS : NORMAL_SPEECH_PAUSE_MS;
    speechTimer.current = setTimeout(flushVoiceBuffer, pause);
  }, [clearSpeechTimer, flushVoiceBuffer]);

  const startRecognition = React.useCallback(async () => {
    const W = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) { setMic("unsupported"); return false; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((tr) => tr.stop());
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setMic(name === "NotFoundError" || name === "OverconstrainedError" ? "missing" : "denied");
      return false;
    }
    const r = new Ctor();
    r.lang = "ru-RU"; r.continuous = true; r.interimResults = true;
    const markListening = () => {
      if (voiceOn.current && rec.current === r && phaseRef.current === "idle") setMic("listening");
    };
    r.onstart = markListening;
    r.onaudiostart = markListening;
    r.onresult = (e) => {
      if (!voiceOn.current || busy.current || phaseRef.current !== "idle") return;
      const draft = updateRecognitionDraft({ final: speechBuffer.current, interim: speechInterim.current }, e);
      speechBuffer.current = draft.final;
      speechInterim.current = draft.interim;
      setInterim(recognitionDraftText(draft));
      // Interim speech means the caller is still talking; don't send the old final.
      clearSpeechTimer();
      if (!draft.interim && speechBuffer.current) scheduleSpeech();
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { voiceOn.current = false; setMic("denied"); }
      else if (e.error === "audio-capture") { voiceOn.current = false; setMic("missing"); }
      else if (e.error === "network") { voiceOn.current = false; setMic("error"); }
      // no-speech / aborted are normal, onend restarts recognition if needed.
    };
    r.onend = () => {
      if (!voiceOn.current || busy.current || phaseRef.current !== "idle") return;
      // Some browsers stop without a final result. Keep the last interim phrase.
      if (speechInterim.current) {
        speechBuffer.current = recognitionDraftText({ final: speechBuffer.current, interim: speechInterim.current });
        speechInterim.current = "";
        setInterim(speechBuffer.current);
      }
      // On some browsers the recognizer stops after silence, not a final event.
      if (speechBuffer.current && !speechTimer.current) scheduleSpeech();
      if (restartTimer.current) clearTimeout(restartTimer.current);
      setMic("starting");
      restartTimer.current = setTimeout(() => {
        restartTimer.current = null;
        if (voiceOn.current && !busy.current && phaseRef.current === "idle" && rec.current === r) {
          try { r.start(); } catch (error) {
            if (error instanceof DOMException && error.name === "InvalidStateError") setMic("listening");
            else { voiceOn.current = false; setMic("error"); }
          }
        }
      }, 200);
    };
    rec.current = r;
    voiceOn.current = true;
    setMic("starting");
    return true;
  }, [scheduleSpeech, clearSpeechTimer]);

  const start = React.useCallback(async (withVoice: boolean) => {
    sessionKey.current++;
    speechKey.current++;
    busy.current = false;
    expectingPhone.current = false;
    clearVoiceBuffer();
    setTtsUnavailable(false);
    conv.current = undefined;
    setLastEngine(null);
    setActive(true);
    setTurns([{ speaker: "ai", text: greeting, latencyMs: 0 }]);
    setMic("off");
    setCallPhase("idle");
    if (withVoice && await startRecognition()) speak(greeting);
  }, [greeting, startRecognition, speak, clearVoiceBuffer, setCallPhase]);

  const toggleMic = async () => {
    if (voiceOn.current) {
      voiceOn.current = false;
      speechKey.current++;
      clearVoiceBuffer();
      if (restartTimer.current) clearTimeout(restartTimer.current);
      pauseMic();
      window.speechSynthesis?.cancel();
      setMic("off");
      setCallPhase("idle");
      return;
    }
    if (await startRecognition()) resumeMic();
  };

  const stop = () => {
    sessionKey.current++;
    speechKey.current++;
    busy.current = false;
    voiceOn.current = false;
    expectingPhone.current = false;
    clearVoiceBuffer();
    if (restartTimer.current) clearTimeout(restartTimer.current);
    setActive(false);
    pauseMic();
    rec.current = null;
    window.speechSynthesis?.cancel();
    setMic("off");
    setCallPhase("idle");
  };
  React.useEffect(() => () => {
    sessionKey.current++;
    speechKey.current++;
    voiceOn.current = false;
    clearSpeechTimer();
    if (restartTimer.current) clearTimeout(restartTimer.current);
    rec.current?.abort();
    window.speechSynthesis?.cancel();
  }, [clearSpeechTimer]);
  React.useEffect(() => { if (autoStart) void start(false); }, [autoStart, start]);

  const micError = mic === "denied" ? t("micDenied") : mic === "missing" ? t("micMissing") : mic === "unsupported" ? t("sttUnsupported") : mic === "error" ? t("sttError") : null;
  const micActive = mic === "starting" || mic === "listening";
  const status = phase === "thinking" ? t("thinking") : phase === "speaking" ? t("speaking") : mic === "starting" ? t("micStarting") : mic === "listening" ? t("listening") : null;
  // Пока разговора не было, вместо пустого списка — что здесь появится. Публичные страницы держат прежний вид
  const idle = look === "cabinet" && !active && turns.length === 0;
  const eng = lastEngine ?? { engine: engine.llm ? "llm" as const : "offline" as const, model: engine.model, mock: engine.mock };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="test-call">
      <div className={cn("flex shrink-0 items-center gap-2", c.head)}>
        <h2 className={cn("min-w-0 flex-1 truncate", c.title)}>{title ?? t("testAi")}</h2>
        {(!engine.pending || lastEngine) && <Tooltip content={eng.engine === "llm" ? eng.model ?? "" : t("engineOfflineHint")}>
          <span data-testid="ai-engine" className={cn("inline-flex h-6 shrink-0 items-center gap-1 truncate whitespace-nowrap rounded-full border px-2 text-[11px]", c.badge, eng.engine === "llm" ? "border-line-strong text-fg-secondary" : "border-warning/40 text-warning")}>
            {eng.engine === "llm" ? <Bot className="size-3" /> : <Cpu className="size-3" />}
            {eng.mock ? t("engineMock") : eng.engine === "llm" ? t("engineLlm", { model: eng.model ?? "LLM" }) : t("engineOffline")}
          </span>
        </Tooltip>}
      </div>
      <div className={cn("flex shrink-0 flex-col gap-2 border-b border-line", c.controls)}>
        {!active ? (
          <>
            <Button variant="primary" className="h-10 justify-center" icon={<PhoneCall />} onClick={() => void start(true)} data-testid="start-voice">{t("voiceStart")}</Button>
            <Button className="h-8 justify-center" icon={<Send />} onClick={() => void start(false)} data-testid="start-text">{t("textStart")}</Button>
          </>
        ) : (
          <div className="flex gap-2">
            <Button variant="danger" className={cn("h-10 flex-1 justify-center", c.end)} icon={<PhoneOff />} onClick={stop} data-testid="end-call">{t("endCall")}</Button>
            <Button className={cn("h-10", c.mic)} icon={micActive ? <MicOff /> : <Mic />} onClick={() => void toggleMic()} aria-label={micActive ? t("micOff") : t("micOn")}>
              {micActive ? t("micOff") : t("micOn")}
            </Button>
            <Button className={cn("h-10", c.icon)} size="icon" icon={<RotateCcw />} aria-label={t("newDialog")} onClick={() => { stop(); void start(false); }} />
          </div>
        )}
        <p className={cn("text-xs", c.note)}>{active ? activeHint ?? t("testAiHint") : t("voiceNote")}</p>
        {micError && <p role="alert" className="text-xs text-warning">{micError}</p>}
        {ttsUnavailable && <p role="alert" className="text-xs text-warning">{t("ttsUnavailable")}</p>}
      </div>
      {(phase !== "idle" || mic === "listening") && <div className="glow-line" aria-hidden />}
      <div className={cn("min-h-0 flex-1 overflow-y-auto", c.body)}>
        {idle ? <p className="text-[13px] text-pretty text-fg-muted">{t("transcriptEmpty")}</p> : <p className={c.section}>{t("liveTranscript")}</p>}
        <ol className="flex flex-col gap-1.5" data-testid="transcript">
          {turns.map((x, i) => (
            <li key={i} className={cn("grid gap-2 text-[13px] leading-5", c.row)} data-speaker={x.speaker}>
              <span className={cn("text-xs leading-5", x.speaker === "ai" ? c.ai : c.you)}>{x.speaker === "ai" ? "AI" : t("you")}</span>
              <span className={cn(x.error && "text-danger")}>
                {x.text}
                {x.latencyMs != null && x.latencyMs > 0 && <span className={cn("ml-1.5 tabular-nums", c.small, x.latencyMs > 2500 ? "text-danger" : x.latencyMs > 1200 && "text-warning")}>{t("latency", { ms: x.latencyMs })}</span>}
                {x.tools && x.tools.length > 0 && <span className={cn("ml-1.5 font-mono", c.small)}>{x.tools.join(" · ")}</span>}
                {x.lead && (
                  <Link href={`/app/leads?open=${x.lead.id}`} data-testid="lead-created"
                    className="mt-1 flex w-fit items-center gap-1.5 rounded-full border border-success/40 bg-success-bg px-2.5 py-0.5 text-xs text-success hover:underline">
                    {t("leadCreated", { number: x.lead.number })} · {t("openInCrm")}<ExternalLink className="size-3" />
                  </Link>
                )}
              </span>
            </li>
          ))}
          {interim && <li className={cn("grid gap-2 text-[13px] italic text-fg-muted", c.row)}><span className="text-xs">{t("you")}</span><span>{interim}…</span></li>}
          {phonePending && <li role="status" className="text-xs text-warning">{t("phonePending")}</li>}
          {status && <li className={cn("grid gap-2 text-xs", c.row, c.note)} aria-live="polite"><span />{status}</li>}
        </ol>
        {active && turns.length <= 1 && (
          <div className="mt-3 flex flex-col gap-1.5">
            <p className="text-xs text-fg-muted">{t("suggestions")}</p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLES.map((k) => t(`samples.${k}`)).map((q) => <button key={q} type="button" onClick={() => void reply(q, voiceOn.current ? "voice" : "chat")} className="h-7 rounded-full border border-line px-2.5 text-xs text-fg-muted hover:bg-hover hover:text-fg">{q}</button>)}
            </div>
          </div>
        )}
        <div ref={end} />
      </div>
      {active && (
        <form onSubmit={(e) => { e.preventDefault(); const v = typed.trim(); if (v) { setTyped(""); void reply(v, voiceOn.current ? "voice" : "chat"); } }} className={cn("flex shrink-0 gap-1.5 border-t border-line", c.composer)}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("testTyping")} aria-label={t("testTyping")} data-testid="chat-input"
            className={cn("min-w-0 flex-1 border bg-bg px-3 text-[13px] focus:outline-none", c.input)} />
          {phase === "speaking"
            ? <Button size="icon" className={c.send} type="button" aria-label={t("stopSpeech")} onClick={() => { speechKey.current++; window.speechSynthesis?.cancel(); setCallPhase("idle"); resumeMic(); }}><Square /></Button>
            : <Button size="icon" className={c.send} variant="primary" aria-label={t("send")} disabled={!typed.trim() || phase === "thinking"} data-testid="chat-send"><Send /></Button>}
        </form>
      )}
    </div>
  );
}

"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Pause, Play, Search } from "lucide-react";
import type { CallTurn } from "@all/types";
import { cn } from "@all/ui";
import { formatMs } from "@/lib/format";
import { isTyping } from "@/lib/use-hotkeys";

import { createCallPlayback, type PlaybackState } from "@/lib/call-playback";
import { TalkTrack } from "./talk-track";

/** Audio resources and every event listener are owned by this effect. */
export function useCallPlayback(_durationMs: number, audioUrl?: string) {
  const [state, setState] = React.useState<PlaybackState>({ pos: 0, playing: false, rate: 1, durationMs: 0, status: audioUrl ? "loading" : "unavailable", error: null });
  const controller = React.useRef<ReturnType<typeof createCallPlayback> | null>(null);
  React.useEffect(() => {
    const playback = createCallPlayback(audioUrl ? new Audio(audioUrl) : null);
    controller.current = playback;
    const sync = () => setState(playback.snapshot());
    const unsubscribe = playback.subscribe(sync);
    sync();
    return () => { unsubscribe(); playback.dispose(); controller.current = null; };
  }, [audioUrl]);
  const setPlaying = React.useCallback((playing: boolean) => { void controller.current?.setPlaying(playing); }, []);
  const seek = React.useCallback((ms: number) => controller.current?.seek(ms), []);
  const setRate = React.useCallback((rate: number) => controller.current?.setRate(rate), []);
  return { ...state, setPlaying, seek, setRate };
}

export type Playback = ReturnType<typeof useCallPlayback>;

/** Полоса перемотки: клик, стрелки, Home и End. Что нарисовано внутри, решает вызывающий. */
function Seekbar({ pb, className, children }: { pb: Playback; className?: string; children: React.ReactNode }) {
  const t = useTranslations("calls");
  const { durationMs } = pb;
  return (
    <div className={cn("relative min-w-0 flex-1 cursor-pointer", className)} role="slider" aria-label={t("position")} aria-valuemin={0} aria-valuemax={durationMs} aria-valuenow={Math.round(pb.pos)} aria-valuetext={`${formatMs(pb.pos)} / ${formatMs(durationMs)}`} aria-disabled={pb.status !== "ready"} tabIndex={0}
      onKeyDown={(e) => {
        const target = e.key === "Home" ? 0 : e.key === "End" ? durationMs : e.key === "ArrowLeft" ? pb.pos - 5000 : e.key === "ArrowRight" ? pb.pos + 5000 : null;
        if (target !== null) { e.preventDefault(); e.stopPropagation(); pb.seek(target); }
      }}
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); pb.seek(((e.clientX - r.left) / r.width) * durationMs); }}>
      {children}
    </div>
  );
}

function PlayButton({ pb, className }: { pb: Playback; className?: string }) {
  const t = useTranslations("calls");
  return (
    <button type="button" disabled={pb.status === "unavailable" || pb.status === "error"} onClick={() => pb.setPlaying(!pb.playing)} aria-label={pb.playing ? t("pause") : t("play")}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-4", className)}>
      {pb.playing ? <Pause className="size-3.5" /> : <Play className="ml-0.5 size-3.5" />}
    </button>
  );
}

function SpeedButton({ pb, className }: { pb: Playback; className?: string }) {
  const t = useTranslations("calls");
  return <button type="button" onClick={() => pb.setRate(pb.rate >= 2 ? 1 : pb.rate + 0.25)} aria-label={t("speed")} className={className}>{pb.rate}×</button>;
}

function PlaybackNote({ pb }: { pb: Playback }) {
  const t = useTranslations("calls");
  if (pb.status !== "unavailable" && pb.status !== "error" && !pb.error) return null;
  return <p role="status" className="text-xs text-fg-muted">{pb.status === "unavailable" ? t("audioUnavailable") : pb.error === "load" ? t("audioLoadError") : t("audioPlayError")}</p>;
}

/**
 * Плеер кабинета с дорожкой разговора. Время реплик известно и без аудио, поэтому дорожка видна всегда,
 * а играет и перематывается, когда есть запись. compact — одна строка для карточки заявки и контакта.
 */
export function CallPlayer({ turns, durationMs, pb, compact, callerName }: { turns: CallTurn[]; durationMs: number; pb: Playback; compact?: boolean; callerName?: string }) {
  const t = useTranslations("calls");
  const te = useTranslations("enums.speaker");
  // Space — пауза, ←/→ — 10 секунд
  React.useEffect(() => {
    if (compact) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || (e.target instanceof Element && e.target.closest("button, input, [role=slider]"))) return;
      if (e.code === "Space") { e.preventDefault(); pb.setPlaying(!pb.playing); }
      if (e.key === "ArrowLeft") { e.preventDefault(); pb.seek(pb.pos - 10_000); }
      if (e.key === "ArrowRight") { e.preventDefault(); pb.seek(pb.pos + 10_000); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pb, compact]);

  const total = pb.durationMs || durationMs;
  const track = (height: number) => (
    <Seekbar pb={pb}><TalkTrack turns={turns} totalMs={total} height={height} label={t("trackLabel")} position={pb.status === "ready" ? pb.pos / total : undefined} /></Seekbar>
  );

  if (compact) {
    return (
      <div className="flex flex-col gap-2" data-playback-status={pb.status}>
        <div className="flex items-center gap-2.5">
          <PlayButton pb={pb} className="size-[34px]" />
          {track(40)}
          <span className="shrink-0 font-mono text-xs text-fg-muted">{pb.pos > 0 ? `${formatMs(pb.pos)} / ` : ""}{formatMs(total)}</span>
        </div>
        <PlaybackNote pb={pb} />
      </div>
    );
  }
  const ghost = "h-[30px] rounded-full px-2.5 text-[13px] font-medium hover:bg-hover disabled:opacity-50";
  return (
    <div className="flex flex-col gap-2.5" data-playback-status={pb.status}>
      <div className="flex items-stretch gap-3.5">
        <div className="flex w-[58px] shrink-0 flex-col justify-around text-xs font-semibold">
          <span className="text-[var(--speaker-ai-text)]">{te("ai")}</span>
          <span className="truncate text-[var(--speaker-caller-text)]">{callerName?.split(" ")[0] || te("caller")}</span>
        </div>
        {track(72)}
      </div>
      <div className="flex items-center gap-1">
        <PlayButton pb={pb} className="size-9" />
        <button type="button" onClick={() => pb.seek(pb.pos - 10_000)} disabled={pb.status !== "ready"} aria-label={t("back10")} className={cn(ghost, "ml-1")}>{t("back10Short")}</button>
        <button type="button" onClick={() => pb.seek(pb.pos + 10_000)} disabled={pb.status !== "ready"} aria-label={t("fwd10")} className={ghost}>{t("fwd10Short")}</button>
        <SpeedButton pb={pb} className={cn(ghost, "tabular-nums")} />
        <span className="ml-auto shrink-0 font-mono text-[13px] text-fg-muted"><span className="text-fg">{formatMs(pb.pos)}</span> / {formatMs(total)}</span>
      </div>
      <PlaybackNote pb={pb} />
    </div>
  );
}

/** Плеер публичных страниц: столбики одной строкой, цвета говорящих задаёт сама страница */
export function RecordingPlayer({ turns, pb }: { turns: CallTurn[]; pb: Playback }) {
  const { durationMs } = pb;
  const bars = React.useMemo(() => waveform(turns, durationMs, 60), [turns, durationMs]);
  const progress = durationMs ? pb.pos / durationMs : 0;
  return (
    <div className="flex flex-col gap-2" data-playback-status={pb.status}>
      <div className="flex items-center gap-2">
        <PlayButton pb={pb} className="size-8" />
        <Seekbar pb={pb} className="h-8">
          <div className="absolute inset-0 flex items-center gap-px">
            {bars.map((b, i) => (
              <span key={i} className={cn("flex-1 rounded-full", b.speaker === "ai" ? "bg-[var(--speaker-ai)]" : b.speaker === "operator" ? "bg-warning" : b.speaker === "caller" ? "bg-[var(--speaker-caller)]" : "bg-line-strong",
                i / bars.length > progress && "opacity-35")} style={{ height: `${Math.round(Math.max(8, b.h * 100))}%` }} />
            ))}
          </div>
        </Seekbar>
        <span className="w-[76px] shrink-0 text-right text-xs tabular-nums text-fg-muted">{formatMs(pb.pos)} / {formatMs(durationMs)}</span>
        <SpeedButton pb={pb} className="h-6 w-11 rounded-full border border-line text-xs tabular-nums text-fg-muted hover:text-fg" />
      </div>
      <PlaybackNote pb={pb} />
    </div>
  );
}

function waveform(turns: CallTurn[], durationMs: number, n: number) {
  const out: { speaker?: CallTurn["speaker"]; h: number }[] = [];
  for (let i = 0; i < n; i++) {
    const at = (i / n) * durationMs;
    const turn = turns.find((t) => at >= t.startMs && at <= t.endMs);
    const seed = Math.sin(i * 12.9898 + (turn?.seq ?? 0) * 78.233) * 43758.5453;
    const h = turn ? 0.35 + (seed - Math.floor(seed)) * 0.65 : 0.08;
    out.push({ speaker: turn?.speaker, h });
  }
  return out;
}

/** Поиск по расшифровке, подсветка найденного и прокрутка к реплике, которая сейчас звучит */
export function useTranscript(turns: CallTurn[], pb: Playback) {
  const [q, setQ] = React.useState("");
  const listRef = React.useRef<HTMLOListElement>(null);
  const currentSeq = turns.find((x) => pb.pos >= x.startMs && pb.pos < x.endMs)?.seq;

  React.useEffect(() => {
    if (currentSeq === undefined || !pb.playing) return;
    listRef.current?.querySelector<HTMLElement>(`[data-seq="${currentSeq}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [currentSeq, pb.playing]);

  const highlight = (text: string) => {
    if (!q.trim()) return text;
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return text;
    return <>{text.slice(0, i)}<mark className="rounded bg-[var(--mark)] text-fg">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
  };
  const visible = q.trim() ? turns.filter((x) => x.text.toLowerCase().includes(q.toLowerCase())) : turns;
  return { q, setQ, listRef, currentSeq, highlight, visible };
}

/** Расшифровка на публичных страницах: реплики с ролями и таймкодами, клик — перемотка, текущая подсвечена */
export function Transcript({ turns, pb, className }: { turns: CallTurn[]; pb: Playback; className?: string }) {
  const t = useTranslations("calls");
  const te = useTranslations("enums.speaker");
  const { q, setQ, listRef, currentSeq, highlight, visible } = useTranscript(turns, pb);
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <label className="relative mb-2 flex h-7 items-center">
        <Search className="pointer-events-none absolute left-2 size-3.5 text-fg-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchTranscript")}
          className="h-7 w-full rounded-full border border-line bg-transparent pl-7 pr-2 text-xs placeholder:text-fg-faint focus:border-fg-muted focus:outline-none" />
      </label>
      <ol ref={listRef} className="flex flex-col gap-0.5">
        {visible.map((x) => (
          <li key={x.seq} data-seq={x.seq}>
            <button type="button" onClick={() => { pb.seek(x.startMs); }} aria-current={x.seq === currentSeq ? "true" : undefined}
              className={cn("grid w-full grid-cols-[44px_64px_1fr] gap-2 rounded-md px-1.5 py-1 text-left text-[13px] leading-5 hover:bg-hover",
                x.seq === currentSeq && "bg-selected")}>
              <span className="text-xs tabular-nums text-fg-faint">{formatMs(x.startMs)}</span>
              <span className={cn("text-xs", x.speaker === "ai" ? "text-[var(--speaker-ai-text)] font-medium" : x.speaker === "operator" ? "text-warning" : "text-[var(--speaker-caller-text)]")}>{te(x.speaker)}</span>
              <span className="min-w-0">
                {highlight(x.text)}
                {x.interrupted && <span className="ml-1.5 rounded-full bg-warning-bg px-1.5 text-[10px] text-warning">{t("interrupted")}</span>}
                {x.latencyMs != null && <span className={cn("ml-1.5 text-[10px] tabular-nums", x.latencyMs > 1200 ? "text-danger" : x.latencyMs > 700 ? "text-warning" : "text-fg-faint")}>{t("ms", { ms: x.latencyMs })}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

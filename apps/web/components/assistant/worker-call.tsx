"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Room } from "livekit-client";
import { ExternalLink, Mic, MicOff, PhoneCall, PhoneOff } from "lucide-react";
import { Button, Pill } from "@all/ui";
import { startVoiceTest } from "@/lib/actions";

type State = "idle" | "connecting" | "active" | "ended" | "error";

/**
 * Разговор с тем же голосовым воркером, который отвечает на телефонные звонки: WebRTC через LiveKit, без SIP.
 * В отличие от TestCall здесь работают серверные распознавание и синтез, перебивание и запись звонка.
 */
export function WorkerCall({ available, reason, onLive }: { available: boolean; reason?: string; onLive?: (live: boolean) => void }) {
  const t = useTranslations("workerCall");
  const [state, setState] = React.useState<State>("idle");
  const [error, setError] = React.useState("");
  const [muted, setMuted] = React.useState(false);
  const [call, setCall] = React.useState<{ id: string; testMode: boolean } | null>(null);
  const room = React.useRef<Room | null>(null);
  const audio = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => () => { void room.current?.disconnect(); }, []);

  const start = async () => {
    setState("connecting"); setError(""); setMuted(false);
    const fail = (message: string) => { void room.current?.disconnect(); room.current = null; setError(message); setState("error"); };
    try {
      // Микрофон — до создания звонка: отказ в доступе не должен оставлять пустой звонок в CRM.
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      probe.getTracks().forEach((track) => track.stop());
    } catch { fail(t("noMicrophone")); return; }
    const started = await startVoiceTest();
    if (!started.ok || !started.data) { fail(started.ok ? t("failed") : started.error); return; }
    setCall({ id: started.data.callId, testMode: started.data.testMode });
    try {
      const { Room, RoomEvent, Track } = await import("livekit-client");
      const next = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true } });
      room.current = next;
      next.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind !== Track.Kind.Audio) return;
        audio.current?.appendChild(track.attach());
        setState("active");
      });
      next.on(RoomEvent.Disconnected, () => { if (room.current === next) { room.current = null; setState("ended"); } });
      await next.connect(started.data.url, started.data.token);
      await next.localParticipant.setMicrophoneEnabled(true);
      window.setTimeout(() => { if (room.current === next && !next.remoteParticipants.size) fail(t("noAnswer")); }, 15_000);
    } catch { fail(t("failed")); }
  };
  const stop = () => { void room.current?.disconnect(); };
  const toggle = async () => {
    await room.current?.localParticipant.setMicrophoneEnabled(muted);
    setMuted(!muted);
  };
  const live = state === "connecting" || state === "active";
  React.useEffect(() => { onLive?.(live); }, [live, onLive]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4" data-testid="worker-call" data-state={state}>
      <p className="text-[13px] text-pretty text-fg-muted">{t("about")}</p>
      {!available && <p role="status" className="rounded-[var(--radius-card)] bg-subtle px-3.5 py-3 text-[13px]">{t("unavailable")} {reason}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {!live
          ? <Button variant="primary" icon={<PhoneCall />} disabled={!available} onClick={() => void start()}>{t("start")}</Button>
          : <>
              <Button variant="danger" icon={<PhoneOff />} onClick={stop}>{t("stop")}</Button>
              <Button icon={muted ? <Mic /> : <MicOff />} disabled={state !== "active"} onClick={() => void toggle()}>{muted ? t("unmute") : t("mute")}</Button>
            </>}
        {state !== "idle" && state !== "error" && <Pill tone={state === "active" ? "success" : "neutral"}>{t(`state.${state}`)}</Pill>}
      </div>
      {call?.testMode && live && <p className="text-xs text-warning">{t("testMode")}</p>}
      {state === "error" && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-bg px-3 py-2 text-[13px] text-danger">{error}</p>}
      {state === "ended" && call && (
        <Link href={`/app/calls?open=${call.id}`} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-link hover:underline hover:underline-offset-2">{t("open")}<ExternalLink className="size-3.5" /></Link>
      )}
      <div ref={audio} hidden />
    </div>
  );
}

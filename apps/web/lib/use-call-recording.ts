"use client";
import * as React from "react";
import type { CallRecording } from "@all/types";
import { fetchCallRecording } from "./read";

type Note = "loading" | "pending" | "failed" | "deleted" | "unavailable" | "expired";
const EXPIRY_MARGIN_MS = 5_000;
/** One automatic renewal per minute: a broken file or a wrong computer clock must not turn into a request loop. */
const AUTO_RENEW_EVERY_MS = 60_000;

export function mayRenew(expiresAt: string | undefined, lastRenewal: number, now: number): boolean {
  return !!expiresAt && Date.parse(expiresAt) - EXPIRY_MARGIN_MS < now && now - lastRenewal >= AUTO_RENEW_EVERY_MS;
}

export function recordingNote(status: CallRecording["status"] | undefined, loading: boolean, broken: boolean): Note | null {
  if (!status || status === "none") return null;
  if (loading) return "loading";
  if (status === "ready") return broken ? "expired" : null;
  return status;
}

/** The audio of a call. The link is short-lived, so it is requested when the card opens and again when it dies. */
export function useCallRecording(callId: string, status: CallRecording["status"] | undefined) {
  const [data, setData] = React.useState<CallRecording | null>(null);
  const [loading, setLoading] = React.useState(status === "ready");
  const [broken, setBroken] = React.useState(false);
  const [request, setRequest] = React.useState(0);
  const lastRenewal = React.useRef(Number.NEGATIVE_INFINITY);
  const exists = !!status && status !== "none";

  React.useEffect(() => {
    if (!exists) return;
    let stale = false;
    fetchCallRecording(callId)
      .then((value) => { if (!stale) { setData(value); setBroken(false); } })
      .catch(() => { if (!stale) setData({ status: "unavailable", url: null }); })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [callId, exists, request]);

  const reload = React.useCallback(() => { setLoading(true); setRequest((n) => n + 1); }, []);
  const expiresAt = data?.expiresAt;
  const onPlaybackError = React.useCallback(() => {
    const now = Date.now();
    if (mayRenew(expiresAt, lastRenewal.current, now)) { lastRenewal.current = now; reload(); }
    else setBroken(true);
  }, [expiresAt, reload]);

  const current = data?.status ?? status;
  return {
    url: data?.url ?? undefined,
    note: recordingNote(current, loading, broken),
    canRetry: !loading && (broken || current === "unavailable" || current === "pending"),
    reload,
    onPlaybackError,
  };
}

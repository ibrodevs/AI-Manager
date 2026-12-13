"use client";
import { useEffect, useRef } from "react";
import type { RealtimeEvent } from "./data/types";

type Handler = (e: RealtimeEvent) => void;
type Subscription = { handler: Handler; onReconnect?: () => void; connected: boolean };
const handlers = new Set<Subscription>();
let source: EventSource | null = null;

function connect() {
  if (source || typeof window === "undefined") return;
  if (document.documentElement.dataset.rt === "off") return;
  source = new EventSource("/api/realtime");
  source.addEventListener("open", (event) => {
    if (event.target !== source) return;
    for (const h of handlers) {
      if (h.connected) h.onReconnect?.();
      h.connected = true;
    }
  }, { once: true });
  source.onmessage = (m) => {
    try {
      const e = JSON.parse(m.data) as RealtimeEvent;
      for (const h of handlers) h.handler(e);
    } catch { /* пропускаем битые события */ }
  };
  source.onerror = () => {
    source?.close();
    source = null;
    setTimeout(() => { if (handlers.size) connect(); }, 3000);
  };
}

/** A new page can subscribe to an already-open shared stream. Only recover
 * after a connection this subscription actually had, not failed first opens. */
export function subscribeRealtime(handler: Handler, onReconnect?: () => void) {
  const h = { handler, onReconnect, connected: source !== null && source.readyState === EventSource.OPEN };
  handlers.add(h);
  connect();
  return () => {
    handlers.delete(h);
    if (!handlers.size) { source?.close(); source = null; }
  };
}

/** Подписка на события Realtime (одно соединение на вкладку) */
export function useRealtime(handler: Handler, onReconnect?: () => void) {
  const ref = useRef({ handler, onReconnect });
  useEffect(() => { ref.current = { handler, onReconnect }; });
  useEffect(() => subscribeRealtime((e) => ref.current.handler(e), () => ref.current.onReconnect?.()), []);
}

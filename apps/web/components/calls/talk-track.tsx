"use client";
import * as React from "react";
import type { CallTurn } from "@all/types";
import { cn } from "@all/ui";
import { trackPaths } from "@/lib/track-paths";

/**
 * Дорожка разговора: сверху говорит наша сторона (AI — фиолетовый, сотрудник — голубой), снизу клиент.
 * По ней без прослушивания видно, кто сколько говорил, где перебивали и с какого места подключился человек.
 */
export function TalkTrack({ turns, totalMs, height = 40, position, label, className }: {
  turns: CallTurn[]; totalMs: number; height?: number;
  /** Доля от начала, 0–1: где сейчас воспроизведение */
  position?: number; label: string; className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const paths = React.useMemo(() => trackPaths(turns, totalMs, width, height), [turns, totalMs, width, height]);
  return (
    <div ref={ref} className={cn("relative w-full", className)} style={{ height }}>
      {width > 0 && (
        <svg role="img" aria-label={label} width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" strokeWidth={2} strokeLinecap="round" className="absolute inset-0">
          <path d={`M0 ${height / 2}H${width}`} stroke="var(--border-strong)" strokeWidth={1} />
          <path d={paths.ai} stroke="var(--speaker-ai)" />
          <path d={paths.operator} stroke="var(--speaker-operator)" />
          <path d={paths.caller} stroke="var(--speaker-caller)" />
        </svg>
      )}
      {position != null && <span aria-hidden className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-focus" style={{ left: `${Math.min(1, Math.max(0, position)) * 100}%` }} />}
    </div>
  );
}

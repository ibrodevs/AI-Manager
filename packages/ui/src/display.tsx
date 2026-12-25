"use client";
import * as React from "react";
import { Tooltip as RTooltip } from "radix-ui";
import { User } from "lucide-react";
import { cn } from "./cn";
import { useUiLabels } from "./labels";
import { buttonClass } from "./button";

/** Полоса показателей: одна рамка на всех, линии между ячейками рисует тень ячейки, лишнее срезает рамка */
export function KpiStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid shrink-0 overflow-hidden rounded-[var(--radius-panel)] border border-line", className)}>{children}</div>;
}

/**
 * Показатель: подпись, крупное число, пояснение. Цвет пояснения говорит, хорошо это или нужно вмешаться.
 * По Stripe: разделение волосяными линиями вместо теней, по левому краю, цифры табличные — число не прыгает при обновлении.
 */
export function Kpi({ label, value, note, tone = "neutral", href, as: A = "a" }: {
  label: string; value: React.ReactNode; note?: React.ReactNode; tone?: "neutral" | "good" | "bad"; href?: string;
  /** Компонент ссылки: в Next.js — Link, чтобы переход был без перезагрузки */
  as?: React.ElementType;
}) {
  const inner = (
    <>
      <span className="truncate text-fg-muted max-md:whitespace-normal max-md:text-xs max-md:leading-4">{label}</span>
      <span className="font-display text-[36px] font-bold leading-10 tracking-[-0.04em] tabular-nums text-fg-strong max-md:order-first max-md:text-[30px] max-md:leading-9">{value}</span>
      <span className={cn("min-h-4 truncate text-xs leading-4 max-md:hidden", tone === "good" ? "font-semibold text-success" : tone === "bad" ? "font-semibold text-danger" : "text-fg-muted")}>{note}</span>
    </>
  );
  const cls = "flex min-w-0 flex-col gap-0.5 bg-bg px-4 pb-3.5 pt-3 text-left text-[13px] leading-5 shadow-[-1px_-1px_0_0_var(--border)] max-md:px-3";
  return href ? <A href={href} className={cn(cls, "transition-colors hover:bg-subtle focus-visible:-outline-offset-2")}>{inner}</A> : <div className={cls}>{inner}</div>;
}

/** Одна строка + кнопка первого действия, без иллюстраций */
export function EmptyState({ title, action, className }: { title: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-10 text-center", className)}>
      <p className="max-w-[42ch] text-[13px] text-pretty text-fg-muted">{title}</p>
      {action}
    </div>
  );
}

export function ErrorState({ title, retry, requestId, retryLabel }: { title: string; retry?: () => void; requestId?: string; retryLabel?: string }) {
  const labels = useUiLabels();
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center" role="alert">
      <p className="text-[13px] text-fg">{title}</p>
      {retry && <button type="button" onClick={retry} className={buttonClass({ size: "sm" })}>{retryLabel ?? labels.retry}</button>}
      {requestId && <p className="font-mono text-[11px] text-fg-faint">request_id: {requestId}</p>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[var(--radius-ui)] bg-active", className)} />;
}

/** Полоса расхода с порогами 80% и 100% */
export function UsageBar({ used, total, label, unit, forecast }: { used: number; total: number; label: string; unit: string; forecast?: number }) {
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  const fpct = forecast != null && total > 0 ? Math.min(100, (forecast / total) * 100) : undefined;
  const tone = pct >= 100 ? "bg-danger-solid" : pct >= 80 ? "bg-warning-solid" : "bg-accent";
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-fg-muted">{label}</span>
        <span className="font-semibold tabular-nums text-fg">
          {used.toLocaleString("ru-RU")} <span className="font-normal text-fg-muted">/ {total.toLocaleString("ru-RU")} {unit}</span>
        </span>
      </div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-active" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        {fpct != null && <div className="absolute inset-y-0 left-0 bg-fg-faint/40" style={{ width: `${fpct}%` }} />}
        <div className={cn("absolute inset-y-0 left-0 rounded-full", tone)} style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 w-px bg-bg" style={{ left: "80%" }} />
      </div>
    </div>
  );
}

/** Инициалы; без имени (или только с номером) — силуэт. me — текущий пользователь: чёрный кружок сразу отличает «моё» от чужого. */
export function Avatar({ name, me, className }: { name?: string; me?: boolean; className?: string }) {
  const initials = /\p{L}/u.test(name ?? "") ? name!.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() : null;
  return (
    <span className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold", me ? "bg-accent text-accent-fg" : "bg-avatar text-fg", className)} title={name}>
      {initials ?? <User className="size-1/2 text-fg-muted" aria-hidden />}
    </span>
  );
}

/**
 * Обычное состояние — без цвета. Пилюля достаётся исключению: цвет на каждой
 * строке перестаёт что-либо значить, и настоящее отклонение в списке уже не заметишь.
 */
export function Quiet({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] text-fg-muted">{children}</span>;
}

/** Время словами («11 мин»): сервер и браузер могут отрисовать его в разные минуты, это не ошибка */
export function TimeText({ children }: { children: React.ReactNode }) {
  return <span suppressHydrationWarning>{children}</span>;
}

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return <RTooltip.Provider delayDuration={300}>{children}</RTooltip.Provider>;
}

export function Tooltip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content side={side} sideOffset={6} className="z-50 max-w-xs rounded-[var(--radius-ui)] bg-accent px-2.5 py-1.5 text-xs text-accent-fg">
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

/** Пары «подпись: значение» в две колонки */
export function DescList({ items, cols = 2 }: { items: { label: string; value: React.ReactNode }[]; cols?: 1 | 2 }) {
  return (
    <dl className={cn("grid gap-x-4 gap-y-3", cols === 2 ? "grid-cols-2" : "grid-cols-1")}>
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 flex-col">
          <dt className="text-xs leading-[17px] text-fg-muted">{it.label}</dt>
          <dd className="min-w-0 truncate text-sm font-medium text-fg">{it.value ?? <span className="text-fg-faint">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-2">
      <h3 className="font-display text-[15px] font-bold leading-5 tracking-[-0.02em] text-fg">{children}</h3>
      {aside}
    </div>
  );
}

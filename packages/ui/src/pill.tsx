import * as React from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "ai" | "accent";

const tint: Record<Tone, string> = {
  neutral: "bg-neutral text-fg-secondary",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  danger: "bg-danger-bg text-danger",
  info: "bg-info-bg text-info",
  ai: "bg-ai-bg text-ai",
  accent: "bg-accent text-accent-fg",
};
const solid: Record<Tone, string> = {
  neutral: "bg-neutral-solid text-neutral-solid-fg",
  success: "bg-success-solid text-success-solid-fg",
  warning: "bg-warning-solid text-warning-solid-fg",
  danger: "bg-danger-solid text-danger-solid-fg",
  info: "bg-info-solid text-info-solid-fg",
  ai: "bg-ai-solid text-ai-solid-fg",
  accent: "bg-accent text-accent-fg",
};

/**
 * Статус: цвет + слово, цвет никогда не единственный носитель смысла.
 * tint — справочный статус, solid — этап, по которому идёт работа, outline — закрыто и внимания не требует.
 */
export function Pill({ tone = "neutral", look = "tint", children, className }: { tone?: Tone; look?: "tint" | "solid" | "outline"; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-[22px] max-w-full items-center whitespace-nowrap rounded-full px-2.5 text-xs",
      look === "solid" ? cn("font-bold", solid[tone]) : look === "outline" ? "font-semibold text-fg-muted shadow-[inset_0_0_0_1px_var(--border-strong)]" : cn("font-semibold", tint[tone]), className)}>
      <span className="truncate">{children}</span>
    </span>
  );
}

export function Tag({ children, tone = "neutral", onRemove, className }: { children: React.ReactNode; tone?: Tone; onRemove?: () => void; className?: string }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium", tint[tone], className)}>
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} className="-mr-1 inline-flex size-4 items-center justify-center rounded-full opacity-60 hover:opacity-100" aria-label="Убрать">×</button>
      )}
    </span>
  );
}

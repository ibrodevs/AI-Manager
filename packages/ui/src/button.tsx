"use client";
import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ai";
type Size = "sm" | "md" | "lg" | "icon" | "icon-sm";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: React.ReactNode;
}

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover",
  secondary: "border border-line-strong bg-elevated text-fg hover:bg-hover",
  ghost: "font-medium text-fg-secondary hover:bg-hover hover:text-fg",
  danger: "bg-danger-bg text-danger hover:brightness-95",
  ai: "bg-ai-bg text-ai hover:brightness-95",
};
const sizes: Record<Size, string> = {
  sm: "h-[30px] gap-1.5 px-3",
  md: "h-[34px] gap-1.5 px-4",
  lg: "h-9 gap-1.5 px-4",
  icon: "size-[34px] justify-center",
  "icon-sm": "size-[30px] justify-center",
};

/** Тот же вид для ссылок и триггеров меню: <Link className={buttonClass({ size: "sm" })}> */
export function buttonClass({ variant = "secondary", size = "md", className }: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "relative inline-flex shrink-0 items-center whitespace-nowrap rounded-full text-[13px] font-semibold leading-5 transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    variants[variant],
    sizes[size],
    (variant === "primary" || variant === "ai") && (size === "md" || size === "lg") && "font-bold",
    className,
  );
}

/**
 * Кнопка-пилюля. Чёрная (primary) — главное действие, одно на карточку; ai — отдаёт работу ассистенту.
 * Состояние загрузки не меняет ширину: иконка заменяется спиннером.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, icon, className, children, disabled, ...props },
  ref,
) {
  return (
    <button ref={ref} data-slot="button" disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass({ variant, size, className })} {...props}>
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

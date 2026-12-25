"use client";
import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "./cn";

const focusRing = "focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none";
const control =
  "w-full rounded-[var(--radius-ui)] border border-[var(--border-input)] bg-bg px-3 text-[13px] text-fg placeholder:text-fg-faint " +
  `hover:border-line-strong ${focusRing} aria-[invalid=true]:border-danger-solid disabled:opacity-60`;

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { size_?: "sm" | "md" }>(
  function Input({ className, size_ = "md", ...props }, ref) {
    return <input ref={ref} className={cn(control, size_ === "sm" ? "h-[30px]" : "h-[34px]", className)} {...props} />;
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(control, "min-h-16 py-2 leading-5", className)} {...props} />;
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { size_?: "sm" | "md" }>(
  function Select({ className, size_ = "md", children, ...props }, ref) {
    return (
      <select ref={ref} className={cn(control, "appearance-none bg-[length:12px] bg-[right_10px_center] bg-no-repeat pr-8", size_ === "sm" ? "h-[30px]" : "h-[34px]", className)}
        style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
        {...props}>
        {children}
      </select>
    );
  },
);

/**
 * Поиск по списку. compact сворачивает поле в круглую кнопку-лупу, если контейнеру (@container) тесно;
 * в фокусе и с введённым текстом поле остаётся раскрытым.
 */
export function SearchInput({ value, onChange, placeholder, compact, className, ...props }: {
  value: string; onChange: (v: string) => void; placeholder: string; compact?: boolean; className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "placeholder">) {
  return (
    <label className={cn("relative flex h-[30px] shrink-0 items-center text-fg-muted transition-[width]",
      compact && "@max-[900px]:w-[30px]! @max-[900px]:focus-within:w-48! @max-[900px]:has-[input:not(:placeholder-shown)]:w-48!", className)}>
      <Search className="pointer-events-none absolute left-2 size-3.5" aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cn("h-full w-full min-w-0 rounded-full border border-line bg-bg pl-[29px] pr-0 text-[13px] text-ellipsis text-fg placeholder:text-fg-muted hover:border-line-strong [&::-webkit-search-cancel-button]:mr-2", focusRing)} {...props} />
    </label>
  );
}

/**
 * Подпись сверху 12px, ошибка под полем, подсказка справа от подписи.
 *
 * Подпись связывается с полем сама: без этого `<label>` висит отдельно и скринридер
 * не называет поле. Если у поля свой id или передан htmlFor — берём их, иначе заводим свой.
 * Подсказка и ошибка подключаются через aria-describedby, поэтому их тоже читают вслух.
 */
export function Field({
  label, hint, error, children, className, aside, htmlFor,
}: { label: React.ReactNode; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string; aside?: React.ReactNode; htmlFor?: string }) {
  const auto = React.useId();
  const only = React.isValidElement<{ id?: string; "aria-describedby"?: string }>(children) ? children : null;
  const ownId = only?.props.id;
  const id = htmlFor ?? ownId ?? (only ? auto : undefined);
  const noteId = error ? `${id ?? auto}-err` : hint ? `${id ?? auto}-hint` : undefined;
  const control = only && (!ownId || noteId)
    ? React.cloneElement(only, {
      ...(ownId ? {} : { id }),
      ...(noteId ? { "aria-describedby": [only.props["aria-describedby"], noteId].filter(Boolean).join(" ") } : {}),
    })
    : children;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-xs text-fg-muted">{label}</label>
        {aside}
      </div>
      {control}
      {error ? <p id={noteId} className="text-xs text-danger" role="alert">{error}</p> : hint ? <p id={noteId} className="text-xs text-fg-faint">{hint}</p> : null}
    </div>
  );
}

export function Checkbox({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="checkbox" className={cn("size-4 shrink-0 cursor-pointer accent-[var(--accent)]", className)} {...props} />;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50", checked ? "bg-accent" : "bg-neutral-solid")}
    >
      <span className={cn("size-4 rounded-full transition-transform", checked ? "translate-x-[18px] bg-accent-fg" : "translate-x-[2px] bg-white")} />
    </button>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-line px-1 font-mono text-[11px] text-fg-muted">{children}</kbd>;
}

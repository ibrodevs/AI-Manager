"use client";
import * as React from "react";
import { Dialog, DropdownMenu, Popover as RPopover, Tabs as RTabs } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "./cn";
import { useUiLabels } from "./labels";
import { buttonClass } from "./button";

const scrim = "fixed inset-0 z-50 bg-[rgba(9,12,29,0.4)]";

/** Боковая панель 480–640px для создания и редактирования; футер закреплён */
export function Sheet({
  open, onOpenChange, title, description, children, footer, width = 520,
}: { open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; width?: number }) {
  const labels = useUiLabels();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(scrim, "data-[state=open]:animate-in")} />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-50 flex max-w-full flex-col bg-elevated shadow-[var(--shadow-pop)] focus:outline-none"
          style={{ width }}
        >
          <div className="flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-line px-5 py-2.5">
            <div className="min-w-0">
              <Dialog.Title className="truncate font-display text-lg font-bold leading-6 tracking-[-0.03em] text-fg">{title}</Dialog.Title>
              {description ? <Dialog.Description className="truncate text-xs text-fg-muted">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{String(title)}</Dialog.Description>}
            </div>
            <Dialog.Close className="-mr-1.5 inline-flex size-[30px] shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg" aria-label={labels.close}>
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Подтверждение опасного действия — единственный случай модалки */
export function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel, cancelLabel, onConfirm, danger, children,
}: { open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; confirmLabel: string; cancelLabel?: string; onConfirm: () => void; danger?: boolean; children?: React.ReactNode }) {
  const labels = useUiLabels();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={scrim} />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[440px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-panel)] bg-elevated p-5 shadow-[var(--shadow-pop)] focus:outline-none">
          <Dialog.Title className="font-display text-lg font-bold leading-6 tracking-[-0.03em] text-balance text-fg">{title}</Dialog.Title>
          {description && <Dialog.Description className="mt-2 text-[13px] text-pretty text-fg-secondary">{description}</Dialog.Description>}
          {children && <div className="mt-3">{children}</div>}
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close className={buttonClass()}>{cancelLabel ?? labels.cancel}</Dialog.Close>
            <button type="button"
              onClick={() => { onConfirm(); onOpenChange(false); }}
              className={buttonClass({ variant: "primary", className: danger ? "bg-danger-solid text-danger-solid-fg hover:bg-danger-solid hover:brightness-90" : undefined })}
            >{confirmLabel}</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;
export function MenuContent({ children, align = "end" }: { children: React.ReactNode; align?: "start" | "end" | "center" }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content align={align} sideOffset={6} collisionPadding={8} className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-48 overflow-y-auto rounded-[var(--radius-card)] bg-elevated p-1 shadow-[var(--shadow-pop)]">
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}
export function MenuItem({ children, onSelect, danger, icon, shortcut, className }: { children: React.ReactNode; onSelect?: () => void; danger?: boolean; icon?: React.ReactNode; shortcut?: string; className?: string }) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn("flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-[8px] px-2.5 text-[13px] outline-none data-[highlighted]:bg-hover [&_svg]:size-4 [&_svg]:text-fg-muted",
        danger ? "text-danger [&_svg]:text-danger" : "text-fg", className)}
    >
      {icon}<span className="flex-1">{children}</span>{shortcut && <span className="font-mono text-xs text-fg-muted">{shortcut}</span>}
    </DropdownMenu.Item>
  );
}
export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-line" />;
}
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <DropdownMenu.Label className="px-2.5 pb-1 pt-1.5 text-xs text-fg-muted">{children}</DropdownMenu.Label>;
}

export const Popover = RPopover.Root;
export const PopoverTrigger = RPopover.Trigger;
export function PopoverContent({ children, className, align = "start" }: { children: React.ReactNode; className?: string; align?: "start" | "end" | "center" }) {
  return (
    <RPopover.Portal>
      <RPopover.Content align={align} sideOffset={6} collisionPadding={8} className={cn("z-50 rounded-[var(--radius-card)] bg-elevated p-2 shadow-[var(--shadow-pop)] focus:outline-none", className)}>
        {children}
      </RPopover.Content>
    </RPopover.Portal>
  );
}

/** Вкладка-пилюля: одинаковая в списках, чатах и карточках */
export const tabClass = (on: boolean) =>
  cn("inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] transition-colors",
    on ? "bg-active px-3 font-semibold text-fg" : "font-medium text-fg-muted hover:bg-hover hover:text-fg");

export function Tabs({ value, onValueChange, items, className }: { value: string; onValueChange: (v: string) => void; items: { value: string; label: React.ReactNode; count?: number; alert?: boolean }[]; className?: string }) {
  return (
    <RTabs.Root value={value} onValueChange={onValueChange}>
      <RTabs.List className={cn("flex items-center gap-0.5", className)}>
        {items.map((it) => (
          <RTabs.Trigger key={it.value} value={it.value} className={tabClass(value === it.value)}>
            {it.label}
            {it.count != null && <TabCount n={it.count} alert={it.alert} />}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
    </RTabs.Root>
  );
}

/** Счётчик на вкладке. alert — кто-то ждёт дольше срока: только тогда он цветной. */
export function TabCount({ n, alert }: { n: number; alert?: boolean }) {
  return <span className={cn("text-xs tabular-nums", alert && n > 0 ? "font-bold text-danger" : "font-normal text-fg-muted")}>{n}</span>;
}

/** Сегментированный переключатель: Таблица / Канбан, День / Неделя */
export function Segmented<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; icon?: React.ReactNode; title?: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-[30px] shrink-0 items-center gap-0.5 rounded-full bg-active p-0.5">
      {items.map((it) => (
        <button key={it.value} type="button" role="radio" aria-checked={value === it.value} aria-label={it.title} title={it.title} onClick={() => onChange(it.value)}
          className={cn("inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] transition-colors [&_svg]:size-4", !it.label && "px-2",
            value === it.value ? "bg-segment font-semibold text-fg" : "font-medium text-fg-secondary hover:text-fg")}>
          {it.icon}{it.label}
        </button>
      ))}
    </div>
  );
}

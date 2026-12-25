"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { ListFilter, Plus, X } from "lucide-react";
import { cn } from "./cn";
import { useUiLabels } from "./labels";
import { buttonClass } from "./button";
import { SearchInput } from "./field";
import { Popover, PopoverContent, PopoverTrigger, TabCount, tabClass } from "./overlay";

/**
 * Список слева, карточка справа. Разделитель тянется, ширина сохраняется, Esc закрывает карточку.
 * До 1024px карточка ложится поверх списка, на телефоне занимает весь экран вместе с шапкой.
 */
export function SplitView({
  list, detail, onClose, storageKey = "split", defaultWidth = 42, minPct = 30, maxPct = 65,
}: { list: React.ReactNode; detail?: React.ReactNode; onClose?: () => void; storageKey?: string; defaultWidth?: number; minPct?: number; maxPct?: number }) {
  const ui = useUiLabels();
  const [pct, setPct] = React.useState(defaultWidth);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    try { const v = Number(localStorage.getItem(`${storageKey}:w`)); if (v >= minPct && v <= maxPct) setPct(v); } catch { /* ignore */ }
  }, [storageKey, minPct, maxPct]);
  React.useEffect(() => {
    if (!detail || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "Escape" && !t.closest("input, textarea, select, [role=dialog], [role=menu]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detail, onClose]);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const p = Math.min(maxPct, Math.max(minPct, ((rect.right - ev.clientX) / rect.width) * 100));
      setPct(p);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setPct((p) => { try { localStorage.setItem(`${storageKey}:w`, String(Math.round(p))); } catch { /* ignore */ } return p; });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div ref={ref} className="relative flex min-h-0 flex-1">
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", detail && "max-md:hidden")}>{list}</div>
      {detail && (
        <>
          <div role="separator" aria-orientation="vertical" aria-label={ui.resize}
            onPointerDown={startDrag}
            className="group relative w-px shrink-0 cursor-col-resize bg-line max-lg:hidden">
            <span className="absolute inset-y-0 -left-1 -right-1 z-10 group-hover:bg-line-strong/50" />
          </div>
          <aside className={cn("flex min-h-0 min-w-[380px] flex-col bg-bg",
            "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:!w-[440px] max-lg:shadow-[var(--shadow-pop)]",
            "max-md:fixed max-md:inset-0 max-md:z-40 max-md:!w-full max-md:min-w-0 max-md:shadow-none")} style={{ width: `${pct}%` }}>{detail}</aside>
        </>
      )}
    </div>
  );
}

export interface FilterOption { value: string; label: string }
export interface FilterDef { key: string; label: string; options: FilterOption[]; multi?: boolean }
export type FilterValues = Record<string, string[]>;
/** alert — счётчик показывает тех, кто ждёт дольше срока, и красится маджентой */
export interface SavedView { id: string; label: string; filters: FilterValues; count?: number; alert?: boolean }

/** Полоса над списком: сохранённые виды, поиск, фильтр. Выбранные фильтры — чипсами во второй строке. */
export function FilterBar({
  defs, values, onChange, search, onSearch, searchPlaceholder, views, activeView, onView, right, labels, onSaveView,
}: {
  defs: FilterDef[]; values: FilterValues; onChange: (v: FilterValues) => void;
  search?: string; onSearch?: (s: string) => void; searchPlaceholder?: string;
  views?: SavedView[]; activeView?: string; onView?: (v: SavedView) => void;
  right?: React.ReactNode;
  onSaveView?: (name: string) => void;
  labels: { addFilter: string; clear: string; any: string; saveView?: string };
}) {
  const active = defs.filter((d) => (values[d.key]?.length ?? 0) > 0);
  const inactive = defs.filter((d) => !(values[d.key]?.length));
  const set = (key: string, vals: string[]) => onChange({ ...values, [key]: vals });
  // Вид уже говорит, что отфильтровано: чипсы нужны, только когда фильтр от него отличается
  const inView = sameFilters(views?.find((v) => v.id === activeView)?.filters, values);

  return (
    <div className="@container shrink-0">
      <div className="flex min-h-12 items-center gap-1.5 px-3 py-2 max-md:flex-wrap">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] max-md:basis-full">
          {views?.map((v) => (
            <button key={v.id} type="button" aria-pressed={inView && activeView === v.id} onClick={() => onView?.(v)} className={tabClass(inView && activeView === v.id)}>
              {v.label}
              {v.count != null && <TabCount n={v.count} alert={v.alert} />}
            </button>
          ))}
        </div>
        {onSearch && <SearchInput data-page-search compact value={search ?? ""} onChange={onSearch} placeholder={searchPlaceholder ?? ""} className="w-60 max-md:flex-1" />}
        {inactive.length > 0 && (
          <Popover>
            <PopoverTrigger className={buttonClass({ size: "sm", className: "border-line font-medium [&_svg]:size-3.5" })}>
              <ListFilter aria-hidden /> {labels.addFilter}
            </PopoverTrigger>
            <PopoverContent align="end" className="w-56 p-1">
              {inactive.map((d) => (
                <Popover key={d.key}>
                  <PopoverTrigger className="flex min-h-8 w-full items-center rounded-[8px] px-2.5 text-left text-[13px] hover:bg-hover">{d.label}</PopoverTrigger>
                  <PopoverContent className="w-60 p-1"><OptionList def={d} value={[]} onChange={(v) => set(d.key, v)} /></PopoverContent>
                </Popover>
              ))}
            </PopoverContent>
          </Popover>
        )}
        {right}
      </div>
      {!inView && active.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
          {active.map((d) => (
            <FilterChip key={d.key} def={d} value={values[d.key] ?? []} onChange={(v) => set(d.key, v)} anyLabel={labels.any} />
          ))}
          <button type="button" onClick={() => onChange({})} className={buttonClass({ variant: "ghost", size: "sm", className: "px-2.5 text-fg-muted" })}>{labels.clear}</button>
          {onSaveView && <SaveView label={labels.saveView ?? "Save view"} onSave={onSaveView} />}
        </div>
      )}
    </div>
  );
}

const filterKey = (f: FilterValues = {}) => JSON.stringify(Object.entries(f).filter(([, v]) => v.length).map(([k, v]) => [k, [...v].sort()]).sort());
const sameFilters = (a: FilterValues | undefined, b: FilterValues) => !!a && filterKey(a) === filterKey(b);

function SaveView({ label, onSave }: { label: string; onSave: (name: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={buttonClass({ variant: "ghost", size: "sm", className: "px-2.5 text-fg-muted [&_svg]:size-3.5" })}>
        <Plus aria-hidden /> {label}
      </PopoverTrigger>
      <PopoverContent className="w-64">
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onSave(name.trim()); setName(""); setOpen(false); } }} className="flex gap-1.5">
          <input autoFocus type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={label} aria-label={label}
            className="h-[30px] min-w-0 flex-1 rounded-[var(--radius-ui)] border border-[var(--border-input)] bg-bg px-2.5 text-[13px] focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none" />
          <button className={buttonClass({ variant: "primary", size: "sm" })}>OK</button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function OptionList({ def, value, onChange }: { def: FilterDef; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex max-h-72 flex-col overflow-y-auto">
      {def.options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" role="checkbox" aria-checked={on}
            onClick={() => onChange(def.multi === false ? [o.value] : on ? value.filter((x) => x !== o.value) : [...value, o.value])}
            className="flex min-h-8 items-center gap-2 rounded-[8px] px-2.5 text-left text-[13px] hover:bg-hover">
            <span aria-hidden className={cn("flex size-4 items-center justify-center rounded-[4px] border text-[11px] leading-none", on ? "border-accent bg-accent text-accent-fg" : "border-line-strong")}>{on ? "✓" : ""}</span>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function FilterChip({ def, value, onChange, anyLabel }: { def: FilterDef; value: string[]; onChange: (v: string[]) => void; anyLabel: string }) {
  const ui = useUiLabels();
  const labels = def.options.filter((o) => value.includes(o.value)).map((o) => o.label);
  return (
    <span className="inline-flex h-[30px] items-center rounded-full bg-info-bg text-[13px] text-info">
      <Popover>
        <PopoverTrigger className="inline-flex h-full items-center gap-1 rounded-full pl-3 pr-1">
          <span>{def.label}:</span>
          <span className="max-w-40 truncate font-semibold">{labels.length ? labels.join(", ") : anyLabel}</span>
        </PopoverTrigger>
        <PopoverContent className="w-60 p-1"><OptionList def={def} value={value} onChange={onChange} /></PopoverContent>
      </Popover>
      <button type="button" onClick={() => onChange([])} className="mr-1 inline-flex size-[22px] items-center justify-center rounded-full hover:bg-hover" aria-label={ui.removeFilter(def.label)}>
        <X className="size-3.5" />
      </button>
    </span>
  );
}

/** Плавающая полоса массовых действий при выборе строк */
export function BulkBar({ count, label, children, onClear, clearLabel }: { count: number; label: string; children: React.ReactNode; onClear: () => void; clearLabel: string }) {
  if (count === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
      <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-[23px] bg-elevated p-2 pl-4 shadow-[var(--shadow-pop)]">
        <span className="pr-1 text-[13px] font-semibold tabular-nums text-fg">{label}</span>
        {children}
        <button type="button" onClick={onClear} className={buttonClass({ variant: "ghost", size: "sm", className: "text-fg-muted" })}>{clearLabel}</button>
      </div>
    </div>
  );
}

/**
 * Куда экраны кабинета отдают пояснение к заголовку и главную кнопку: место для них держит верхняя полоса оболочки.
 * Без провайдера (суперадминка) PageHeader рисует обычную шапку сам.
 */
const TopbarSlots = React.createContext<{ meta: HTMLElement | null; action: HTMLElement | null } | null>(null);
export const TopbarSlotsProvider = TopbarSlots.Provider;

/**
 * Заголовок экрана. В кабинете сам заголовок пишет верхняя полоса, сюда передают:
 * meta — пояснение рядом с заголовком, action — одна главная кнопка, children — инструменты экрана (своя строка под полосой).
 */
export function PageHeader({ title, meta, action, children }: { title: React.ReactNode; meta?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode }) {
  const slots = React.useContext(TopbarSlots);
  if (slots) {
    return (
      <>
        {meta != null && slots.meta && createPortal(meta, slots.meta)}
        {action && slots.action && createPortal(action, slots.action)}
        {children && <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-1.5 px-3 py-2">{children}</div>}
      </>
    );
  }
  return (
    <div className="flex min-h-[52px] shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2">
      <h1 className="font-display text-[22px] font-bold leading-7 tracking-[-0.03em] text-fg">{title}</h1>
      {meta != null && <div className="pt-0.5 text-[13px] text-fg-muted">{meta}</div>}
      <div className="ml-auto flex items-center gap-1.5">{children}{action}</div>
    </div>
  );
}

/**
 * Раздел формы (приём Attio): слева — что это и зачем, справа — сами поля.
 * Пояснение слева, а не подписью под полем: его читают один раз, а поля перечитывают.
 * wide — для таблиц: пояснение сверху, содержимое во всю ширину; aside — управляющий элемент в строке заголовка.
 * Колонки зависят от ширины самого раздела, а не окна: рядом бывает меню настроек или панель теста.
 * Поле во всю ширину — className="col-span-full".
 */
export function Section({ title, about, wide, aside, children }: { title: string; about: React.ReactNode; wide?: boolean; aside?: React.ReactNode; children: React.ReactNode }) {
  const head = (
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-sm font-semibold leading-5">{title}</h2>
        {wide && aside}
      </div>
      <p className={cn("pt-1 text-[13px] leading-[18px] text-pretty text-fg-muted", wide && "max-w-[72ch]")}>{about}</p>
    </div>
  );
  // Таблице колонка в 520 px тесна: у широкой секции пояснение встаёт сверху
  if (wide) return <section className="flex flex-col gap-3 border-b border-line py-5 first:pt-0 last:border-0">{head}{children}</section>;
  return (
    <section className="@container border-b border-line py-5 first:pt-0 last:border-0">
      <div className="grid gap-x-8 gap-y-3 @min-[640px]:grid-cols-[minmax(200px,264px)_minmax(0,1fr)]">
        {head}
        <div className="@container min-w-0 max-w-[520px]"><div className="grid grid-cols-1 gap-3 @min-[400px]:grid-cols-2">{children}</div></div>
      </div>
    </section>
  );
}

export function Panel({ title, aside, children, className, bodyClassName }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[var(--radius-panel)] border border-line bg-bg", className)}>
      {title && (
        <header className="flex min-h-[46px] shrink-0 items-center justify-between gap-3 px-4 pb-1.5 pt-3">
          <h2 className="truncate font-display text-[17px] font-bold leading-6 tracking-[-0.03em] text-fg">{title}</h2>
          {aside}
        </header>
      )}
      <div className={cn("min-h-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

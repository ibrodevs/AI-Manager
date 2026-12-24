"use client";
import * as React from "react";
import { cn } from "./cn";
import { Pill, type Tone } from "./pill";

export interface KanbanColumn<K extends string> {
  key: K;
  label: string;
  tone?: Tone;
  look?: "tint" | "solid" | "outline";
  /** Что делать с карточками в колонке: подсказка на заголовке и текст пустой колонки */
  hint?: string;
  /** Колонка свёрнута по умолчанию (например, «Закрытые») */
  collapsed?: boolean;
  /** Запрет бросать сюда карточку (с пояснением) */
  dropDisabled?: string;
}

/**
 * Канбан: колонки по статусам, перетаскивание, счётчики, свёрнутые колонки.
 * Клавиатура: Shift + ←/→ на выбранной карточке переносят её в соседнюю колонку, Enter открывает.
 */
export function KanbanBoard<T, K extends string>({
  columns, items, getId, getColumn, renderCard, onMove, onOpen, activeId, storageKey, footer, highlightIds, limit = 100, labels,
}: {
  columns: KanbanColumn<K>[];
  items: T[];
  getId: (t: T) => string;
  getColumn: (t: T) => K;
  renderCard: (t: T) => React.ReactNode;
  onMove: (t: T, to: K) => void;
  onOpen?: (t: T) => void;
  activeId?: string;
  storageKey?: string;
  footer?: (col: K, items: T[]) => React.ReactNode;
  highlightIds?: Set<string>;
  limit?: number;
  labels: { empty: string; drop: string; more: (n: number) => string; expand: string; collapse: string };
}) {
  const [collapsed, setCollapsed] = React.useState<Set<K>>(() => new Set(columns.filter((c) => c.collapsed).map((c) => c.key)));
  const [over, setOver] = React.useState<K | null>(null);
  const [dragging, setDragging] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!storageKey) return;
    try { const raw = localStorage.getItem(`${storageKey}:collapsed`); if (raw) setCollapsed(new Set(JSON.parse(raw) as K[])); } catch { /* приватный режим */ }
  }, [storageKey]);
  const toggle = (k: K) => setCollapsed((c) => {
    const n = new Set(c);
    if (n.has(k)) n.delete(k); else n.add(k);
    try { if (storageKey) localStorage.setItem(`${storageKey}:collapsed`, JSON.stringify([...n])); } catch { /* ignore */ }
    return n;
  });

  const byCol = (k: K) => items.filter((i) => getColumn(i) === k);
  const keyMove = (e: React.KeyboardEvent, item: T) => {
    if (e.target !== e.currentTarget) return; // кнопки внутри карточки обрабатывают клавиши сами
    const idx = columns.findIndex((c) => c.key === getColumn(item));
    if (e.key === "Enter") { e.preventDefault(); onOpen?.(item); }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && e.shiftKey) {
      e.preventDefault();
      const next = columns[idx + (e.key === "ArrowRight" ? 1 : -1)];
      if (next && !next.dropDisabled) onMove(item, next.key);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 gap-2 overflow-x-auto px-3 pb-3 max-md:snap-x max-md:snap-mandatory" role="list">
      {columns.map((col) => {
        const list = byCol(col.key);
        const isCollapsed = collapsed.has(col.key);
        const canDrop = dragging && !col.dropDisabled;
        return (
          <section key={col.key} aria-label={`${col.label}: ${list.length}`} role="listitem"
            onDragOver={(e) => { if (col.dropDisabled) return; e.preventDefault(); setOver(col.key); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => {
              e.preventDefault(); setOver(null); setDragging(null);
              const id = e.dataTransfer.getData("text/kanban");
              const it = items.find((x) => getId(x) === id);
              if (it && getColumn(it) !== col.key && !col.dropDisabled) onMove(it, col.key);
            }}
            className={cn("flex min-h-0 flex-col rounded-[var(--radius-panel)] bg-subtle outline-dashed outline-1 -outline-offset-1 outline-transparent transition-[outline-color,background-color] max-md:snap-start",
              isCollapsed ? "w-9 shrink-0" : "min-w-[222px] max-w-[420px] flex-[1_1_222px] max-md:min-w-[82vw]",
              over === col.key ? "bg-selected outline-focus" : canDrop && "outline-line-strong",
              dragging && col.dropDisabled && "opacity-50")}>
            <button type="button" onClick={() => toggle(col.key)} aria-expanded={!isCollapsed} title={[col.hint, isCollapsed ? labels.expand : labels.collapse].filter(Boolean).join(". ")}
              className={cn("flex shrink-0 items-center gap-2 rounded-[var(--radius-panel)] text-left", isCollapsed ? "h-full flex-col gap-2.5 py-3" : "px-3 pb-2 pt-2.5")}>
              <Pill tone={col.tone ?? "neutral"} look={col.look} className={isCollapsed ? "h-auto w-[22px] justify-center [writing-mode:vertical-rl]" : ""}>{col.label}</Pill>
              <span className={cn("text-[13px] font-semibold tabular-nums text-fg-muted", isCollapsed && "text-xs [writing-mode:vertical-rl]")}>{list.length}</span>
            </button>
            {!isCollapsed && (
              <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
                {list.length === 0 && <li className="px-3 py-6 text-center text-xs text-pretty text-fg-muted">{dragging && !col.dropDisabled ? labels.drop : col.hint ?? labels.empty}</li>}
                {list.slice(0, limit).map((it) => {
                  const id = getId(it);
                  return (
                    <li key={id} draggable tabIndex={0} aria-current={activeId === id ? "true" : undefined}
                      onDragStart={(e) => { e.dataTransfer.setData("text/kanban", id); e.dataTransfer.effectAllowed = "move"; setDragging(id); }}
                      onDragEnd={() => { setDragging(null); setOver(null); }}
                      onClick={() => onOpen?.(it)} onKeyDown={(e) => keyMove(e, it)}
                      className={cn("group flex shrink-0 cursor-grab flex-col gap-1.5 rounded-[var(--radius-card)] border border-line bg-elevated px-3 pb-3 pt-2.5 transition-[border-color,box-shadow] hover:border-line-strong active:cursor-grabbing",
                        activeId === id && "border-focus shadow-[0_0_0_1px_var(--focus)] hover:border-focus", dragging === id && "opacity-40",
                        highlightIds?.has(id) && "animate-[flash_3s_ease-out]")}>
                      {renderCard(it)}
                    </li>
                  );
                })}
                {list.length > limit && <li className="px-2 py-1 text-center text-xs text-fg-muted">{labels.more(list.length - limit)}</li>}
              </ul>
            )}
            {!isCollapsed && footer?.(col.key, list)}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Действие на карточке: не открывает карточку и не начинает перетаскивание.
 * quiet — круглая кнопка-иконка, которая появляется при наведении и фокусе: в покое карточка показывает только главное.
 */
export function CardAction({ children, onClick, title, quiet, className }: { children: React.ReactNode; onClick: () => void; title?: string; quiet?: boolean; className?: string }) {
  return (
    <button type="button" title={title} aria-label={title} draggable={false}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onMouseDown={(e) => e.stopPropagation()}
      className={cn("inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-full text-[13px] font-semibold transition-colors [&_svg]:size-3.5",
        quiet
          ? "hidden size-7 text-fg-muted hover:bg-active hover:text-fg group-focus-within:inline-flex group-hover:inline-flex"
          : "border border-line-strong bg-elevated px-3 text-fg hover:border-accent hover:bg-accent hover:text-accent-fg", className)}>
      {children}
    </button>
  );
}

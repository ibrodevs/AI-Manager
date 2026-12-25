"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Checkbox, Input, Select, Textarea, Tooltip, cn } from "@all/ui";
import { LANGUAGE_OPTIONS, parseLanguages, type FieldDef } from "@all/dialog";
import type { Weekday } from "@all/types";

/** Поле анкеты: подпись, уровень О/Р/Д, источник автозаполнения, подсказка «Что указать» и пример */
export function FieldEditor({ def, value, source, onChange, disabled, levelLabel, levelFull, highlight }: { def: FieldDef; value: unknown; source?: string; onChange: (v: unknown) => void; disabled: boolean; levelLabel: string; levelFull: string; highlight?: boolean }) {
  const t = useTranslations("knowledge");
  const id = `f-${def.key}`;
  const wide = def.kind === "textarea" || def.kind === "hours" || def.kind === "list";
  const empty = value == null || value === "" || (typeof value === "object" && Object.keys(value as object).length === 0);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "md:col-span-2", highlight && "rounded-[var(--radius-ui)] ring-2 ring-focus ring-offset-4 ring-offset-[var(--bg-app)]")}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-[13px] font-medium">{def.label}</label>
        {/* Кнопка, а не span: расшифровку уровня получают и с клавиатуры, и с экранным диктором */}
        <Tooltip content={levelFull}>
          <button type="button" aria-label={levelFull} className={cn("cursor-help rounded-[5px] px-1.5 text-[11px] font-semibold leading-4", def.level === "required" ? (empty ? "bg-warning-bg text-warning" : "bg-neutral text-fg-secondary") : "text-fg-muted")}>{levelLabel}</button>
        </Tooltip>
        {source && source !== "manual" && <span className="text-xs text-fg-muted">{t("source", { source: t(`sources.${source}` as "sources.manual") })}</span>}
      </div>
      {def.kind === "text" && <Input id={id} disabled={disabled} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={def.example} />}
      {def.kind === "phones" && <Input id={id} disabled={disabled} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={def.example} />}
      {def.key === "style.languages" ? (
        <div id={id} role="group" aria-label={def.label} className="flex flex-wrap gap-2">
          {[
            ...LANGUAGE_OPTIONS,
            ...parseLanguages(value).filter((code) => !LANGUAGE_OPTIONS.some((option) => option.code === code)).map((code) => ({ code, label: `${code} (из прежней анкеты)` })),
          ].map(({ code, label }) => {
            const selected = parseLanguages(value);
            return <label key={code} className={cn("flex min-h-[34px] cursor-pointer items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong px-3 text-[13px]", selected.includes(code) && "border-focus bg-info-bg font-medium", disabled && "cursor-not-allowed opacity-60")}>
              <Checkbox value={code} disabled={disabled} checked={selected.includes(code)} onChange={(event) => onChange(event.target.checked ? [...selected, code] : selected.filter((item) => item !== code))} />
              {label}
            </label>;
          })}
        </div>
      ) : null}
      {(def.kind === "textarea" || (def.kind === "list" && def.key !== "style.languages")) && (
        <Textarea id={id} disabled={disabled} rows={def.kind === "list" ? 3 : 3} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={def.kind === "list" ? `${t("listPh")}${def.example ? `\n${def.example}` : ""}` : def.example} />
      )}
      {def.kind === "select" && (
        <Select id={id} disabled={disabled} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {def.options?.map((o) => <option key={o} value={o}>{OPTION_LABEL[o] ?? o}</option>)}
        </Select>
      )}
      {def.kind === "hours" && <HoursEditor id={id} value={(value as Record<Weekday, [string, string][]>) ?? {}} onChange={onChange} disabled={disabled} />}
      <p className="text-xs leading-4 text-pretty text-fg-muted">{def.key === "style.languages" ? "Выберите один или несколько языков общения" : def.hint}{def.example && def.kind !== "list" ? <> · {t("example")}: <span className="text-fg-secondary">{def.example}</span></> : null}</p>
    </div>
  );
}

/** Что значат буквы у полей: на сенсорном экране подсказку навести нельзя */
export function LevelLegend({ className }: { className?: string }) {
  const te = useTranslations("enums");
  return (
    <p className={cn("flex flex-wrap gap-x-3 text-xs text-fg-muted", className)}>
      {(["required", "recommended", "optional"] as const).map((l) => <span key={l} className="whitespace-nowrap"><span className="font-semibold text-fg-secondary">{te(`level.${l}`)}</span> — {te(`levelFull.${l}`).toLowerCase()}</span>)}
    </p>
  );
}

const OPTION_LABEL: Record<string, string> = {
  autoservice: "Автосервис", salon: "Салон красоты", clinic: "Клиника", dental: "Стоматология", service: "Сервисная компания", polyclinic: "Поликлиника",
  transfer: "Перевести звонок", callback: "Заявка на перезвон", vy: "На «вы»", name: "По имени", friendly: "Дружелюбный", business: "Деловой", warm: "Тёплый",
};

const DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export function HoursEditor({ id, value, onChange, disabled }: { id: string; value: Partial<Record<Weekday, [string, string][]>>; onChange: (v: unknown) => void; disabled: boolean }) {
  const te = useTranslations("enums.weekday");
  const t = useTranslations("knowledge");
  const set = (d: Weekday, ranges: [string, string][]) => onChange({ ...value, [d]: ranges });
  return (
    <div id={id} tabIndex={-1} className="grid grid-cols-1 overflow-hidden rounded-[var(--radius-card)] border border-line sm:grid-cols-7">
      {DAYS.map((d) => {
        const ranges = value[d] ?? [];
        const closed = ranges.length === 0;
        return (
          <div key={d} className="flex flex-col gap-1 border-line p-2 max-sm:border-b sm:border-r sm:last:border-r-0">
            <div className="flex items-center justify-between text-xs"><span className="text-[13px] font-semibold">{te(d)}</span>
              <button type="button" disabled={disabled} onClick={() => set(d, closed ? [["09:00", "18:00"]] : [])} aria-label={`${te(d)}: ${closed ? "рабочий день" : "выходной"}`} className="inline-flex size-5 items-center justify-center rounded-full text-[13px] text-fg-muted hover:bg-hover hover:text-fg">{closed ? "+" : "×"}</button>
            </div>
            {closed ? <span className="text-xs text-fg-muted">{t("hoursClosed")}</span> : ranges.map((r, i) => (
              <div key={i} className="flex flex-col gap-0.5">
                <input type="time" disabled={disabled} value={r[0]} onChange={(e) => set(d, ranges.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} className="h-7 rounded-[7px] border border-line-strong bg-bg px-1 text-xs tabular-nums focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none" aria-label={`${te(d)} с`} />
                <input type="time" disabled={disabled} value={r[1]} onChange={(e) => set(d, ranges.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} className="h-7 rounded-[7px] border border-line-strong bg-bg px-1 text-xs tabular-nums focus:border-[var(--input-focus)] focus:shadow-[var(--input-ring)] focus:outline-none" aria-label={`${te(d)} до`} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}


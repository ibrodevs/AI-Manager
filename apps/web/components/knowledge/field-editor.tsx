"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Input, Select, Textarea, Tooltip, cn } from "@all/ui";
import { LANGUAGE_OPTIONS, parseLanguages, type FieldDef } from "@all/dialog";
import type { Weekday } from "@all/types";

/** Поле анкеты: подпись, уровень О/Р/Д, источник автозаполнения, подсказка «Что указать» и пример */
export function FieldEditor({ def, value, source, onChange, disabled, levelLabel, levelFull, highlight, applicability }: { def: FieldDef; value: unknown; source?: string; onChange: (v: unknown) => void; disabled: boolean; levelLabel: string; levelFull: string; highlight?: boolean; applicability?:{reason?:string;change:(skip:boolean,reason:string)=>Promise<void>} }) {
  const t = useTranslations("knowledge");
  const id = `f-${def.key}`;
  const skipped = Boolean(applicability?.reason);
  const locked = disabled || skipped;
  const wide = def.kind === "textarea" || def.kind === "hours" || def.kind === "list";
  const empty = value == null || value === "" || (typeof value === "object" && Object.keys(value as object).length === 0);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "md:col-span-2", highlight && "rounded-[10px] ring-1 ring-fg-muted ring-offset-4 ring-offset-[var(--bg-app)]")}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-xs text-fg-secondary">{def.label}</label>
        <Tooltip content={levelFull}>
          <span className={cn("rounded px-1 text-[10px] font-medium", def.level === "required" ? (empty ? "bg-warning-bg text-warning" : "bg-active text-fg-secondary") : "text-fg-faint")}>{levelLabel}</span>
        </Tooltip>
        {source && source !== "manual" && <span className="text-[10px] text-fg-faint">{t("source", { source: t(`sources.${source}` as "sources.manual") })}</span>}
      </div>
      {def.kind === "text" && def.key!=="promo.dates" && <Input id={id} disabled={locked} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={def.example} />}
      {def.key==="promo.dates" && <PromoDates id={id} value={String(value??"")} onChange={onChange} disabled={locked} />}
      {def.kind === "phones" && <Input id={id} disabled={locked} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={def.example} />}
      {def.key === "style.languages" ? (
        <div id={id} role="group" aria-label={def.label} className="flex flex-wrap gap-2">
          {[
            ...LANGUAGE_OPTIONS,
            ...parseLanguages(value).filter((code) => !LANGUAGE_OPTIONS.some((option) => option.code === code)).map((code) => ({ code, label: `${code} (из прежней анкеты)` })),
          ].map(({ code, label }) => {
            const selected = parseLanguages(value);
            return <label key={code} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm", selected.includes(code) && "bg-active text-fg", disabled && "cursor-not-allowed opacity-60")}>
              <input type="checkbox" value={code} disabled={locked} checked={selected.includes(code)} onChange={(event) => onChange(event.target.checked ? [...selected, code] : selected.filter((item) => item !== code))} />
              {label}
            </label>;
          })}
        </div>
      ) : null}
      {(def.kind === "textarea" || (def.kind === "list" && def.key !== "style.languages")) && (
        <Textarea id={id} disabled={locked} rows={def.kind === "list" ? 3 : 3} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={def.kind === "list" ? `${t("listPh")}${def.example ? `\n${def.example}` : ""}` : def.example} />
      )}
      {def.kind === "select" && (
        <Select id={id} disabled={locked} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {def.options?.map((o) => <option key={o} value={o}>{OPTION_LABEL[o] ?? o}</option>)}
        </Select>
      )}
      {def.kind === "hours" && <HoursEditor id={id} value={(value as Record<Weekday, [string, string][]>) ?? {}} onChange={onChange} disabled={locked} />}
      {applicability&&<div className="text-xs">
        {skipped&&<span>Не применимо: {applicability.reason} · </span>}
        {!disabled&&<button type="button" className="underline" onClick={()=>{
          if(skipped){void applicability.change(false,"");return;}
          const reason=window.prompt("Почему поле не применяется?");if(reason?.trim())void applicability.change(true,reason.trim());
        }}>{skipped?"Восстановить поле":"Не применимо"}</button>}
      </div>}
      <p className="text-xs leading-4 text-fg-faint">{def.key === "style.languages" ? "Выберите один или несколько языков общения" : def.hint}{def.example && def.kind !== "list" ? <> · {t("example")}: <span className="text-fg-muted">{def.example}</span></> : null}</p>
    </div>
  );
}

const OPTION_LABEL: Record<string, string> = {
  autoservice: "Автосервис", salon: "Салон красоты", clinic: "Клиника", dental: "Стоматология", service: "Сервисная компания", polyclinic: "Поликлиника",
  other: "Другая сфера", message:"Отправить сообщение", transfer: "Перевести звонок", callback: "Заявка на перезвон", vy: "На «вы»", name: "По имени", friendly: "Дружелюбный", business: "Деловой", warm: "Тёплый",
};

const DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export function HoursEditor({ id, value, onChange, disabled }: { id: string; value: Partial<Record<Weekday, [string, string][]>>; onChange: (v: unknown) => void; disabled: boolean }) {
  const te = useTranslations("enums.weekday");
  const t = useTranslations("knowledge");
  const set = (d: Weekday, ranges: [string, string][]) => onChange({ ...value, [d]: ranges });
  return (
    <div id={id} tabIndex={-1} className="grid grid-cols-1 overflow-hidden rounded-[10px] border border-line sm:grid-cols-7">
      {DAYS.map((d) => {
        const ranges = value[d] ?? [];
        const closed = ranges.length === 0;
        return (
          <div key={d} className="flex flex-col gap-1 border-line p-2 max-sm:border-b sm:border-r sm:last:border-r-0">
            <div className="flex items-center justify-between text-xs"><span className="font-medium">{te(d)}</span>
              <button type="button" aria-label={`${te(d)}: ${closed ? "добавить рабочие часы" : "удалить рабочие часы"}`} disabled={disabled} onClick={() => set(d, closed ? [["09:00", "18:00"]] : [])} className="text-[10px] text-fg-faint hover:text-fg">{closed ? "+" : "×"}</button>
            </div>
            {closed ? <span className="text-xs text-fg-faint">{t("hoursClosed")}</span> : ranges.map((r, i) => (
              <div key={i} className="flex flex-col gap-0.5">
                <input type="time" disabled={disabled} value={r[0]} onChange={(e) => set(d, ranges.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} className="h-6 rounded border border-line bg-bg px-1 text-xs tabular-nums" aria-label={`${te(d)} с`} />
                <input type="time" disabled={disabled} value={r[1]} onChange={(e) => set(d, ranges.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} className="h-6 rounded border border-line bg-bg px-1 text-xs tabular-nums" aria-label={`${te(d)} до`} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}


function PromoDates({id,value,onChange,disabled}:{id:string;value:string;onChange:(value:string)=>void;disabled:boolean}) {
  const pair = value.match(/^(\d{4}-\d{2}-\d{2})\s+(?:—|–|до)\s+(\d{4}-\d{2}-\d{2})$/);
  const [from,setFrom]=React.useState(pair?.[1]??"");
  const [to,setTo]=React.useState(pair?.[2]??"");
  function changed(start:string,end:string) {
    setFrom(start);setTo(end);
    if(!start&&!end) onChange("");
    else if(start&&end&&start<=end) onChange(`${start} — ${end}`);
  }
  return <div id={id} className="flex flex-wrap items-center gap-2 text-xs">
    <label>Начало акции <Input type="date" aria-label="Начало акции" value={from} disabled={disabled} onChange={e=>changed(e.target.value,to)}/></label>
    <label>Окончание акции <Input type="date" aria-label="Окончание акции" value={to} min={from||undefined} disabled={disabled} onChange={e=>changed(from,e.target.value)}/></label>
    {value&&!pair&&<p role="note">Старый срок не распознан. Выберите обе даты перед публикацией.</p>}
    {from&&to&&from>to&&<p role="alert">Окончание не может быть раньше начала.</p>}
  </div>;
}

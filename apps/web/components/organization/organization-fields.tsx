"use client";

import { useId, type ReactNode } from "react";
import { Field, Input } from "@all/ui";
import { DAYS, type Hours, type OrgOption } from "@/lib/organization-types";

export const panel = "min-w-0 rounded-xl border border-line p-4";
export const grid = "grid grid-cols-1 gap-3 sm:grid-cols-2";
export const caption = "text-xs text-fg-muted";
export const roles = { owner: "Собственник", admin: "Администратор", staff: "Сотрудник", accountant: "Бухгалтер" } as const;
const dayNames = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const timeRange = /^([01]\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]\d|2[0-3]):([0-5]\d)$/;

export function FormField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <Field label={label} htmlFor={id}>{children(id)}</Field>;
}

export function HoursFields({ value, disabled, label = "Рабочий график" }: { value?: Hours; disabled?: boolean; label?: string }) {
  return <fieldset disabled={disabled} className={`${grid} rounded-md border border-line p-3`}>
    <legend className="px-1 text-sm font-medium">{label}</legend>
    <p className={`${caption} sm:col-span-2`}>Например: 09:00-12:00, 13:00-18:00. Пустое поле означает выходной.</p>
    {DAYS.map((day, index) => <FormField key={day} label={dayNames[index]!}>{(id) => <Input id={id} name={`hours_${day}`} defaultValue={value?.[day]?.map((span) => Array.isArray(span) ? span.join("-") : `${span.start}-${span.end}`).join(", ") ?? ""} placeholder="09:00-18:00" maxLength={100} />}</FormField>)}
  </fieldset>;
}

export function hoursData(data: FormData): Hours {
  return Object.fromEntries(DAYS.flatMap((day, index) => {
    const input = String(data.get(`hours_${day}`) || "").trim();
    if (!input) return [];
    return [[day, input.split(",").map((text) => {
      const m = timeRange.exec(text.trim());
      if (!m) throw new Error(`${dayNames[index]}: введите интервалы в формате 09:00-18:00.`);
      const start = `${m[1]}:${m[2]}`, end = `${m[3]}:${m[4]}`;
      if (start >= end) throw new Error(`${dayNames[index]}: время закрытия должно быть позже открытия.`);
      return { start, end };
    })]];
  }));
}

export function Options({ choices, value, name, label, disabled }: { choices: OrgOption[]; value: string[]; name: string; label: string; disabled?: boolean }) {
  const known = new Set(choices.map((x) => x.id));
  return <fieldset disabled={disabled} className="rounded-md border border-line p-3">
    <legend className="px-1 text-sm font-medium">{label}</legend>
    {choices.length === 0 && <p className={caption}>Нет доступных записей.</p>}
    <div className="flex max-h-32 flex-wrap gap-3 overflow-y-auto">
      {choices.map((x) => <label key={x.id} className="flex items-center gap-1.5 text-xs">
        <input type="checkbox" name={name} value={x.id} defaultChecked={value.includes(x.id)} className="accent-[var(--text)]" /> {x.name}
      </label>)}
    </div>
    {value.filter((id) => !known.has(id)).map((id) => <input type="hidden" key={id} name={name} value={id} />)}
  </fieldset>;
}

export function Notice({ error, status }: { error?: string; status?: string }) {
  return <>{error && <p role="alert" className="text-sm text-danger">{error}</p>}{status && <p role="status" className="text-sm text-fg">{status}</p>}</>;
}

"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Button, cn } from "@all/ui";

/**
 * Панель сохранения под формой, одна на Настройки, Ассистента и Тариф. Прилипает к низу экрана:
 * уйти, не заметив несохранённое, нельзя. Кнопка ждёт изменений, иначе непонятно, сработало ли нажатие.
 */
export function SaveBar({ dirty, saving, blocked, note, onSave, onCancel, className }: {
  dirty: boolean;
  saving?: boolean;
  /** Почему сохранить нельзя: кнопка выключена, причина стоит рядом с ней */
  blocked?: string;
  /** Что не сохранено; по умолчанию «Есть несохранённые изменения» */
  note?: string;
  /** Без onSave кнопка отправляет форму, внутри которой стоит панель */
  onSave?: () => void;
  onCancel: () => void;
  className?: string;
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  return (
    <div className={cn("sticky bottom-0 z-10 -mx-4 mt-1 flex items-center gap-2.5 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur-sm xl:-mx-6 xl:px-6", className)}>
      <Button variant="primary" type={onSave ? "button" : "submit"} disabled={!dirty || saving || !!blocked} onClick={onSave}>{saving ? tc("saving") : tc("save")}</Button>
      {dirty && <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>{tc("cancel")}</Button>}
      <span role="status" className={cn("min-w-0 text-[13px] leading-[18px] text-pretty", blocked ? "text-danger" : "text-fg-muted")}>{dirty && (blocked ?? note ?? t("unsaved"))}</span>
    </div>
  );
}

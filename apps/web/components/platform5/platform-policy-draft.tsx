"use client";

import { useCallback, useEffect, useState, useTransition, type FormEvent } from "react";
import { Button, Input, Textarea } from "@all/ui";
import { FormField, grid, panel } from "@/components/organization/organization-fields";

type Draft = {
  version: number;
  state: "draft";
  publicText: string;
  consentText: string;
  dataRetentionDays: number | null;
  recordingRetentionDays: number | null;
};
const API = "/api/platform-management/policy-drafts";
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const days = (form: FormData, key: string) => text(form, key) ? Number(text(form, key)) : null;

export function PlatformPolicyDraft() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [pending, start] = useTransition();
  const load = useCallback(async () => {
    try {
      const response = await fetch(API, { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 403 ? "Нужна подтверждённая сессия владельца платформы." : "Не удалось загрузить черновик.");
      setDraft(await response.json() as Draft);
      setError("");
      setNotice("");
      setConflict(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить черновик.");
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || pending || conflict) return;
    const form = new FormData(event.currentTarget);
    start(async () => {
      setError("");
      setNotice("");
      try {
        const response = await fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: draft.version,
            reason: text(form, "reason"),
            publicText: text(form, "publicText"),
            consentText: text(form, "consentText"),
            dataRetentionDays: days(form, "dataRetentionDays"),
            recordingRetentionDays: days(form, "recordingRetentionDays"),
          }),
        });
        if (response.status === 409) {
          setConflict(true);
          setError("Есть новая версия. Скопируйте свои правки перед загрузкой актуального черновика.");
          return;
        }
        const result = await response.json();
        if (!response.ok) {
          const detail = typeof result.detail === "string" ? result.detail : "Проверьте заполнение полей и права доступа.";
          throw new Error(detail);
        }
        setDraft(result as Draft);
        setNotice("Черновик сохранён.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Не удалось сохранить черновик.");
      }
    });
  }

  return <section className={panel} aria-label="Черновики политик">
    <h1 className="font-display text-2xl">Черновики политик</h1>
    <p className="my-3 text-sm text-fg-muted">Предложения для согласования. Сохранение не публикует тексты, не меняет действующие сроки и не удаляет данные. Не вводите контактные данные или секреты.</p>
    {error && <p role="alert" className="my-2 text-sm text-danger">{error}</p>}
    {notice && <p role="status" className="my-2 text-sm">{notice}</p>}
    {(!draft && error || conflict) && <Button type="button" disabled={pending} onClick={() => start(load)}>Загрузить актуальный черновик</Button>}
    {!draft && !error && <p role="status">Загружаем черновик…</p>}
    {draft && <form key={draft.version} onSubmit={save} className="space-y-4">
      <p className="text-sm">Версия черновика: {draft.version}</p>
      <FormField label="Публичный текст">{id => <Textarea id={id} name="publicText" maxLength={20000} rows={5} defaultValue={draft.publicText} />}</FormField>
      <FormField label="Текст согласия">{id => <Textarea id={id} name="consentText" maxLength={20000} rows={5} defaultValue={draft.consentText} />}</FormField>
      <div className={grid}>
        <FormField label="Предлагаемый срок хранения данных, дней">{id => <Input id={id} name="dataRetentionDays" type="number" min={1} max={3650} step={1} defaultValue={draft.dataRetentionDays ?? ""} />}</FormField>
        <FormField label="Предлагаемый срок хранения записей, дней">{id => <Input id={id} name="recordingRetentionDays" type="number" min={1} max={3650} step={1} defaultValue={draft.recordingRetentionDays ?? ""} />}</FormField>
      </div>
      <p className="text-xs text-fg-muted">Оставьте поле пустым, если срок ещё не предложен.</p>
      <FormField label="Причина изменения">{id => <Input id={id} name="reason" minLength={8} maxLength={150} required />}</FormField>
      <Button type="submit" disabled={pending || conflict}>{pending ? "Подождите…" : "Сохранить черновик"}</Button>
    </form>}
  </section>;
}

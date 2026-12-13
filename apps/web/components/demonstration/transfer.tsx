"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { DEMO_WORKSPACES_PATH } from "@/lib/identity-return";
import { demoCode } from "@/lib/demonstration-routes";
import { box, button, demoFetch, field } from "./contract";

type TransferPreview = {
  targetCompanyName: string;
  targetCompanyId: string | number;
  version: number;
  importedFields: string[];
  skippedFields: string[];
  fields: Record<string, string>;
};
type Receipt = { status: "transferred" | "already_transferred" | "no_changes"; importedFields: string[]; skippedFields: string[] };
const fieldNames: Record<string, string> = { "company.name": "Название компании", "company.description": "Описание компании" };
const describe = (name: string) => fieldNames[name] || name;
const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export function DemoTransfer({ company }: { company: string }) {
  // The code must never fall into a browser's default GET submit during hydration.
  const ready = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const [inputCode, setInputCode] = useState("");
  const [stage, setStage] = useState<{ code: string; preview: TransferPreview } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  async function preview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const code = inputCode.trim();
    if (!demoCode.test(code)) { setIssue("Введите действующий код веб-демо."); return; }
    setReceipt(null); setStage(null); setBusy(true); setIssue("");
    try {
      const preview = await demoFetch<TransferPreview>("transfer/preview", "POST", { code });
      setStage({ code, preview }); setInputCode("");
    } catch (e) { setIssue(e instanceof Error ? e.message : "Предпросмотр недоступен."); }
    finally { setBusy(false); }
  }
  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stage || busy) return;
    setBusy(true); setIssue("");
    try {
      const result = await demoFetch<Receipt>("transfer", "POST", {
        code: stage.code, confirm: true, expectedCompanyId: stage.preview.targetCompanyId, expectedVersion: stage.preview.version, expectedFields: stage.preview.importedFields,
      });
      setReceipt(result); setStage(null);
    } catch (e) { setIssue(e instanceof Error ? e.message : "Не удалось перенести данные."); }
    finally { setBusy(false); }
  }
  return <section className="max-w-2xl space-y-4">
    <h1 className="font-display text-3xl">Перенос данных веб-демо</h1>
    <p className="break-words">Выбранная компания: <strong>{company}</strong>. <Link className="underline" href={DEMO_WORKSPACES_PATH}>Сменить компанию</Link></p>
    <p>Только владелец после подтверждения входа может перенести вручную проверенные данные в пустые поля текущей анкеты. Существующие значения и опубликованная база знаний не изменяются.</p>
    {issue && <p role="alert">{issue}</p>}
    {receipt && <div role="status" data-testid="demo-transfer-receipt" className={box}>
      <p>{receipt.status === "already_transferred" ? "Эта сессия уже обработана." : receipt.importedFields.length ? "Подтверждённые данные перенесены в черновик." : "В анкете ничего не изменилось."}</p>
      {!!receipt.skippedFields.length && <p>Сохранены существующие значения: {receipt.skippedFields.map(describe).join(", ")}</p>}
      <Link className="underline" href="/app/knowledge">Открыть анкету и базу знаний</Link>
    </div>}
    <form method="post" className={box} onSubmit={e => void preview(e)}>
      <label className="block">Код веб-демо<input className={field} name="code" value={inputCode} onChange={e => setInputCode(e.target.value)} disabled={!ready || busy} required minLength={32} maxLength={32} type="password" autoComplete="off" /></label>
      <button className={button} disabled={!ready || busy}>Предпросмотр переноса</button>
    </form>
    {stage && <form method="post" className={box} onSubmit={e => void confirm(e)}>
      <h2 className="font-semibold">Перенос в черновик: <span className="break-words">{stage.preview.targetCompanyName}</span></h2>
      {stage.preview.importedFields.length ? <dl className="grid gap-2">
        {stage.preview.importedFields.map(key => <div className="break-words" key={key}><dt className="font-semibold">{describe(key)}</dt><dd>{stage.preview.fields[key]}</dd></div>)}
        </dl> : <p>Нет пустых полей для переноса. Анкета не изменится.</p>}
      {!!stage.preview.skippedFields.length && <p>Не заменяем: {stage.preview.skippedFields.map(describe).join(", ")}</p>}
      <label className="flex items-start gap-2"><input type="checkbox" required /> Подтверждаю указанные данные и текущую компанию.</label>
      <button className={button} disabled={busy}>Подтвердить перенос</button>
    </form>}
  </section>;
}

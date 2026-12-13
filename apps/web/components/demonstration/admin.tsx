"use client";

import { useEffect, useState, type FormEvent } from "react";
import { demoCode } from "@/lib/demonstration-routes";
import { box, button, dateLabel, DemoError, demoFetch, field, reviewLabels, type DemoSession, type Template } from "./contract";
import ru from "@/messages/ru.json";
const templateRole: Record<string, string> = ru.demoWeb.role;

const labels = new Map([
  ["name", "Название"], ["amount", "Значение"], ["currency", "Валюта"],
  ["question", "Вопрос"], ["answer", "Ответ"], ["id", "Ключ слота"],
  ["label", "Подпись слота"], ["service", "Услуга слота"],
]);
function Rows<T extends object>({ title, rows, keys, empty, onChange }: {
  title: string; rows: T[]; keys: readonly (keyof T & string)[]; empty: T; onChange: (rows: T[]) => void;
}) {
  return <fieldset className="min-w-0 space-y-2 rounded-md border border-line p-3">
    <legend className="px-1 font-semibold">{title}</legend>
    {rows.map((row, i) => <div key={i} className="grid min-w-0 gap-2 rounded-md border border-line p-2 sm:grid-cols-2">
      {keys.map(key => <label key={key} className="block min-w-0 text-sm">
        {labels.get(key) || key} {i + 1}
        <input className={field} value={String(row[key])} maxLength={key === "answer" ? 500 : key === "question" ? 240 : key === "id" ? 32 : key === "currency" ? 3 : 120} required
          onChange={e => onChange(rows.map((item, index) => index === i ? { ...item, [key]: e.target.value } : item))} />
      </label>)}
      <button type="button" className={button} onClick={() => onChange(rows.filter((_, index) => index !== i))}>Удалить строку {i + 1}</button>
    </div>)}
    <button type="button" className={button} disabled={rows.length >= (title === "FAQ" || title === "Демонстрационные слоты" ? 12 : 8)} onClick={() => onChange([...rows, empty])}>Добавить строку</button>
  </fieldset>;
}

function TemplateEditor({ template, replace }: { template: Template; replace: (data: Template) => void }) {
  const [draft, setDraft] = useState(template);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const update = <Key extends keyof Template>(key: Key, value: Template[Key]) => setDraft(old => ({ ...old, [key]: value }));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setSaving(true); setError(""); setNotice("");
    const { version, slug, prices, ...rest } = draft;
    try {
      const cooked = prices.map(item => ({ ...item, currency: item.currency.toUpperCase(), amount: Number(item.amount) }));
      if (cooked.some(item => !Number.isInteger(item.amount) || item.amount < 0 || item.amount > 1000000 || !["KGS", "KZT", "RUB", "USD"].includes(item.currency))) {
        setError("Укажите целую цену от 0 до 1 000 000 и валюту KGS, KZT, RUB или USD.");
        return;
      }
      const modified = Object.fromEntries(Object.entries({ ...rest, prices: cooked }).filter(([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(template[key as keyof Template])));
      if (!Object.keys(modified).length) { setNotice("Нет изменений."); return; }
      const { template: updated } = await demoFetch<{ template: Template }>("admin/templates/" + slug, "PATCH", {
        ...modified, expectedVersion: version,
      });
      setDraft(updated); replace(updated); setNotice("Шаблон сохранён.");
    } catch (error) {
      setError(error instanceof DemoError && error.status === 409
        ? "Шаблон уже изменён. Скопируйте нужные изменения и обновите список перед новым сохранением."
        : error instanceof Error ? error.message : "Не удалось сохранить шаблон.");
    } finally { setSaving(false); }
  }
  return <form method="post" className={box} onSubmit={e => void submit(e)}>
    <h2 className="text-xl font-semibold">Шаблон: {templateRole[template.slug] || template.companyName}</h2>
    <p>Версия {draft.version}. Только вымышленные данные, цены и сотрудники.</p>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <fieldset disabled={saving} className="grid min-w-0 gap-3">
      <label className="block">Название демонстрационной компании<input className={field} required maxLength={120} value={draft.companyName} onChange={e => update("companyName", e.target.value)} /></label>
      <label className="block">Описание шаблона<input className={field} required maxLength={500} value={draft.description} onChange={e => update("description", e.target.value)} /></label>
      <Rows title="Услуги" rows={draft.services} keys={["name"]} empty={{ name: "" }} onChange={v => update("services", v)} />
      <Rows title="Цены" rows={draft.prices} keys={["name", "amount", "currency"]} empty={{ name: "", amount: "", currency: "KGS" }} onChange={v => update("prices", v)} />
      <Rows title="Сотрудники" rows={draft.staff} keys={["name"]} empty={{ name: "" }} onChange={v => update("staff", v)} />
      <label className="block">График<input className={field} required maxLength={250} value={draft.schedule} onChange={e => update("schedule", e.target.value)} /></label>
      <Rows title="FAQ" rows={draft.faq} keys={["question", "answer"]} empty={{ question: "", answer: "" }} onChange={v => update("faq", v)} />
      <label className="block">Правила записи<input className={field} required maxLength={500} value={draft.bookingRules} onChange={e => update("bookingRules", e.target.value)} /></label>
      <Rows title="Демонстрационные слоты" rows={draft.slots} keys={["id", "label", "service"]} empty={{ id: "", label: "", service: "" }} onChange={v => update("slots", v)} />
      <label className="block">Приветствие будущего ассистента<input className={field} required maxLength={200} value={draft.assistantSettings.greeting} onChange={e => update("assistantSettings", { ...draft.assistantSettings, greeting: e.target.value })} /></label>
      <label className="block">Стиль будущего ассистента<input className={field} required maxLength={80} value={draft.assistantSettings.tone} onChange={e => update("assistantSettings", { ...draft.assistantSettings, tone: e.target.value })} /></label>
      <button className={button}>Сохранить демо-шаблон</button>
    </fieldset>
  </form>;
}

type Review = {
  mode: "your_business"; sourceUrl: string; reviewStatus: DemoSession["reviewStatus"]; version: number;
  fields: { brandName?: string; businessDescription?: string }; expiresAt: string;
};
function ManualReview() {
  const [review, setReview] = useState<{ code: string; item: Review } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function lookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget); const code = String(f.get("code") || "").trim();
    if (!demoCode.test(code)) { setError("Ожидается действующий код из веб-демо."); return; }
    const reason = String(f.get("reason") || "").trim();
    setReview(null); setBusy(true); setError(""); setNotice("");
    try {
      const item = await demoFetch<Review>("admin/review/lookup", "POST", { code, reason });
      setReview({ code, item });
    } catch (error) { setError(error instanceof Error ? error.message : "Не удалось открыть проверку."); }
    finally { setBusy(false); }
  }
  async function decide(e: FormEvent<HTMLFormElement>, opened: NonNullable<typeof review>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const decision = f.get("decision") === "rejected" ? "rejected" : "approved";
    const reason = String(f.get("reason") || "").trim();
    const fields = decision === "approved" ? {
      brandName: String(f.get("brandName") || "").trim(),
      businessDescription: String(f.get("businessDescription") || "").trim(),
    } : undefined;
    if (decision === "approved" && (!fields?.brandName || !fields.businessDescription)) { setError("Укажите название и описание."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const item = await demoFetch<Review>("admin/review", "POST", { code: opened.code, decision, reason, fields, expectedVersion: opened.item.version });
      setReview({ code: opened.code, item }); setNotice("Решение сохранено.");
    } catch (error) { setError(error instanceof Error ? error.message : "Не удалось сохранить решение."); }
    finally { setBusy(false); }
  }
  return <section className={box} aria-label="Ручная проверка Ваш бизнес">
    <h2 className="text-xl font-semibold">Ручная проверка «Ваш бизнес»</h2>
    <p>Откройте запись по коду с разрешения заявителя. Вводите только сведения, которые можно использовать. Сервис не открывает внешний сайт, не загружает файлы и не использует AI.</p>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <form method="post" className="grid gap-3" onSubmit={e => void lookup(e)}>
      <label className="block">Код демосессии<input className={field} name="code" required minLength={32} maxLength={32} type="password" autoComplete="off" /></label>
      <label className="block">Причина просмотра<input className={field} name="reason" required minLength={8} maxLength={150} autoComplete="off" /></label>
      <button className={button} disabled={busy}>Найти демосессию</button>
    </form>
    {review && <div className="space-y-3 border-t border-line pt-3">
      <p className="break-all">Домен: {review.item.sourceUrl}</p>
      <p data-testid="demo-admin-review-status">Проверка: {reviewLabels[review.item.reviewStatus]}</p>
      <p>Истекает {dateLabel(review.item.expiresAt)}</p>
      <form method="post" key={review.item.version} className="grid gap-3" onSubmit={e => void decide(e, review)}>
        <label className="block">Разрешённое название<input className={field} name="brandName" maxLength={120} defaultValue={review.item.fields.brandName || ""} autoComplete="off" /></label>
        <label className="block">Разрешённое описание<input className={field} name="businessDescription" maxLength={500} defaultValue={review.item.fields.businessDescription || ""} /></label>
        <label className="block">Решение<select className={field} name="decision" defaultValue={review.item.reviewStatus === "rejected" ? "rejected" : "approved"}><option value="approved">Одобрить</option><option value="rejected">Отклонить</option></select></label>
        <label className="block">Причина решения<input className={field} name="reason" required minLength={8} maxLength={150} autoComplete="off" /></label>
        <button className={button} disabled={busy}>Сохранить решение</button>
      </form>
    </div>}
  </section>;
}

export function DemoAdmin() {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let live = true;
    demoFetch<{ templates: Template[] }>("admin/templates").then(r => {
      if (live) { setTemplates(r.templates); setSlug(old => r.templates.some(t => t.slug === old) ? old : r.templates[0]?.slug || ""); }
    }).catch(error => { if (live) setError(error instanceof Error ? error.message : "Не удалось загрузить демо-роли."); });
    return () => { live = false; };
  }, [generation]);
  const selected = templates?.find(t => t.slug === slug);
  return <section className="space-y-5">
    <h1 className="font-display text-3xl">Демонстрационный сервис</h1>
    {error && <p role="alert">{error}</p>}
    {!error && !templates && <p role="status">Загружаем демо-роли…</p>}
    {templates && <div className="flex flex-wrap items-end gap-2">
      <label className="block min-w-0 grow">Шаблон демо-роли<select className={field} value={slug} onChange={e => setSlug(e.target.value)}>
        {templates.map(t => <option key={t.slug} value={t.slug}>{templateRole[t.slug] || t.companyName}</option>)}
      </select></label>
      <button type="button" className={button} onClick={() => { setError(""); setGeneration(v => v + 1); }}>Обновить список</button>
    </div>}
    {selected && <TemplateEditor key={selected.slug + ":" + generation} template={selected}
      replace={next => setTemplates(old => old?.map(t => t.slug === next.slug ? next : t) || null)} />}
    {!!templates?.length && <ManualReview />}
  </section>;
}

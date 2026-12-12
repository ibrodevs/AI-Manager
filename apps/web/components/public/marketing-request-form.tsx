"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { UTM_KEYS, type MarketingSource } from "@/lib/marketing-constants";
import { submitMarketingRequest } from "@/lib/public-marketing-actions";

let pageAttribution: Record<string, string> = {};
const noSubscribe = () => () => {};
const fieldStyle = "block w-full rounded-lg border border-white/35 bg-[#181818] px-3 py-2 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";

function attribution() {
  const current = new URLSearchParams(window.location.search);
  // Transient campaign context for same-site navigation; no tracking cookie,
  // localStorage, raw URL, referrer, or external analytics beacon.
  if (UTM_KEYS.some((key) => current.has(key))) {
    pageAttribution = Object.fromEntries(UTM_KEYS.flatMap((key) => {
      const value = current.get(key)?.trim();
      return value ? [[key, value.slice(0, 180)]] : [];
    }));
  }
  return pageAttribution;
}

export function TrackPublicAttribution() {
  useEffect(() => { attribution(); }, []);
  return null;
}

export function MarketingRequestForm({ source, noticeVersion }: { source: MarketingSource; noticeVersion: string }) {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  const nonce = useRef<string | null>(null);
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || result?.ok) return;
    submitting.current = true;
    setBusy(true);
    setResult(null);
    const form = new FormData(event.currentTarget);
    try {
      nonce.current ??= window.crypto.randomUUID();
      setResult(await submitMarketingRequest({
        requestId: nonce.current, source, noticeVersion, utm: attribution(),
        name: form.get("name"), companyName: form.get("companyName"),
        contactEmail: form.get("contactEmail"), consent: form.get("consent") === "on",
      }));
    } catch {
      setResult({ ok: false, message: "Не удалось подтвердить сохранение запроса. Повторите позже." });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <div className="max-w-xl">
    {!result?.ok && <form className="grid gap-4" onSubmit={submit}>
      <label className="grid gap-1">Имя<input name="name" autoComplete="name" maxLength={100} required className={fieldStyle} /></label>
      <label className="grid gap-1">Компания (необязательно)<input name="companyName" autoComplete="organization" maxLength={140} className={fieldStyle} /></label>
      <label className="grid gap-1">Email для ответа<input type="email" name="contactEmail" autoComplete="email" maxLength={254} required className={fieldStyle} /></label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="consent" required className="mt-1 size-5 shrink-0" />
        <span>Согласен на обработку этих данных, источника и UTM-меток для рассмотрения запроса отделом продаж.</span>
      </label>
      <button type="submit" disabled={!ready || busy} className="min-h-11 w-fit rounded-full bg-white px-5 text-black disabled:opacity-50">
        {busy ? "Сохраняем…" : "Отправить запрос"}
      </button>
    </form>}
    <div aria-live="polite" className="mt-2">
      {result && <p role={result.ok ? "status" : "alert"}>{result.message}</p>}
    </div>
  </div>;
}

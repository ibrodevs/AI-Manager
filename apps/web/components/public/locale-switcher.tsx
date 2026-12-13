"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setLocale } from "@/lib/actions";

/** Keep the current URL, any one-time fragment read by the result component, and form state. */
export function LocaleSwitcher() {
  const locale = useLocale();
  const t = useTranslations("authCore");
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return <div>
    <div className="inline-flex rounded-lg border border-current/25 p-0.5 text-xs" role="group" aria-label={t("language")} aria-busy={pending}>
      {(["ru", "ky"] as const).map(code => (
        <button key={code} type="button" aria-pressed={locale === code} disabled={pending}
          lang={code} className="min-h-10 min-w-10 rounded-md px-2 aria-pressed:bg-white/15 aria-pressed:font-semibold aria-pressed:underline aria-pressed:underline-offset-4 focus-visible:outline-2"
          onClick={() => {
            if (locale === code || pending) return;
            setFailed(false);
            start(async () => {
              try { await setLocale(code); }
              catch { setFailed(true); }
            });
          }}>{code === "ky" ? "Кыргызча" : "Русский"}</button>
      ))}
    </div>
    {failed && <p role="alert" className="max-w-40 text-xs">{t("languageFailure")}</p>}
  </div>;
}

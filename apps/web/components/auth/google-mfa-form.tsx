"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Field, Input } from "@all/ui";
import { finishGoogleMfa } from "@/lib/django-google-actions";
import { identityDestination, identityLink } from "@/lib/identity-return";

export function GoogleMfaForm({ setupSecret, next }: { setupSecret?: string; next: string }) {
  const auth = useTranslations("auth");
  const t = useTranslations("authCore");
  const router = useRouter();
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string>();
  const [loading, start] = useTransition();

  return <form method="post" className="flex flex-col gap-4" onSubmit={(event) => {
    event.preventDefault();
    start(async () => {
      setError(undefined);
      const result = await finishGoogleMfa(otp);
      if (!result.ok) { setError(result.error); return; }
      router.replace(identityDestination(result.next)); router.refresh();
    });
  }}>
    <h1 className="font-display text-2xl">{t("security")}</h1>
    <Field label={auth("totpCode")} htmlFor="google-otp"><Input autoFocus id="google-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))} required /></Field>
    {setupSecret && <p className="break-all text-xs text-fg-muted">{auth("totpSetup")} <code data-testid="totp-setup-secret">{setupSecret}</code></p>}
    {error && <p className="text-xs text-danger" role="alert">{error}</p>}
    <Button variant="primary" loading={loading} disabled={otp.length !== 6}>{auth("signIn")}</Button>
    <Link className="text-xs underline" href={identityLink("/login", next)}>{t("startAgain")}</Link>
  </form>;
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { Button, Field, Input } from "@all/ui";
import { startGoogleIdentity } from "@/lib/django-google-actions";
import { runIdentityFlow } from "@/lib/django-identity-actions";
import { identityDestination, identityLink } from "@/lib/identity-return";
import type { IdentityChannels } from "@/lib/identity-types";

type Mode = "password" | "code" | "register" | "reset";
type Step = "start" | "challenge" | "totp";
const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export function DjangoIdentityForm({ initialMode, next, channels, googleError }: { initialMode: Mode; next: string; channels: IdentityChannels; googleError?: "google" | "google_terms_required" }) {
  const t = useTranslations("authCore");
  const auth = useTranslations("auth");
  const router = useRouter();
  const ready = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [step, setStep] = useState<Step>("start");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [challenge, setChallenge] = useState<string>();
  const [secret, setSecret] = useState<string>();
  const [code, setCode] = useState("");
  const [resetMfa, setResetMfa] = useState(false);
  const [resetOtp, setResetOtp] = useState("");
  const [error, setError] = useState<string | undefined>(googleError === "google_terms_required" ? "googleTermsRequired" : googleError ? "googleFailed" : undefined);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => {
      setCooldown(cooldown - 1);
      if (cooldown === 1) setError(previous => previous === "rateLimit" ? undefined : previous);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  const [status, setStatus] = useState<string>();
  const [pending, start] = useTransition();
  const [refreshing, refresh] = useTransition();
  const channelAvailable = contact.trim().startsWith("+") ? channels.sms : contact.trim() ? channels.email : channels.sms || channels.email;
  const startDisabled = !contact.trim() || (mode !== "password" && !channelAvailable) || (mode === "register" && !consent);

  function changeMode(nextMode: Mode) {
    setMode(nextMode); setStep("start"); setChallenge(undefined); setSecret(undefined);
    setCooldown(0); setResetMfa(false); setResetOtp(""); setCode(""); setError(undefined); setStatus(undefined); setPassword(""); setConsent(false);
  }

  function submit() {
    if (pending || cooldown || (step === "start" && startDisabled)) return;
    start(async () => {
      setError(undefined);
      setStatus(undefined);
      const result = await runIdentityFlow({ mode, step, contact, password, name, consent, challenge, code, otp: resetOtp })
        .catch(() => null);
      if (!result) { setError("requestFailed"); return; }
      if (!result.ok) {
        if (mode === "reset" && result.code === "mfa_required") { setResetMfa(true); return; }
        if (result.status === 429) setCooldown(result.retryAfterSeconds ?? 0);
        const reason = result.status === 429 ? "rateLimit"
          : result.code === "mfa_recovery_required" ? "mfaRecoveryRequired"
          : result.code === "mfa_enrol_password_required" ? "mfaSetupRequired"
          : result.code === "invalid_credentials" ? "invalidCredentials"
          : result.code === "invalid_challenge" ? "invalidCode"
          : result.status === 400 ? "invalidInput"
          : result.status && result.status >= 500 ? "serviceUnavailable" : "requestFailed";
        setError(reason);
        return;
      }
      if (result.kind === "session") { router.replace(identityDestination(next)); router.refresh(); return; }
      if (result.kind === "completed") {
        changeMode("password");
        setStatus(result.reason === "reset" ? "passwordReset" : "registrationDone");
        return;
      }
      setChallenge(result.challenge);
      setCode("");
      if (result.kind === "totp") {
        setStep("totp"); setSecret(result.setupSecret); setPassword(""); return;
      }
      setStep("challenge");
      setStatus("deliveryConditional");
      if (mode !== "register") setPassword("");
    });
  }

  const title = mode === "register" ? auth("signupTitle") : mode === "reset" ? auth("resetTitle") : auth("loginTitle");
  return (
    <form method="post" className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); submit(); }} data-testid="login-form">
      <h1 className="font-display text-2xl font-medium tracking-[-0.03em]">{title}</h1>
      {step === "start" && (
        <>
          {mode === "register" && <Field label={auth("inviteName")} htmlFor="name"><Input id="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>}
          <Field label={mode === "password" ? auth("email") : auth("contact")} htmlFor="email">
            <Input id="email" name="email" type="text" maxLength={254} autoComplete="username" autoFocus required value={contact} onChange={(e) => setContact(e.target.value)}
              placeholder={auth("contactPh")} className="h-10" aria-invalid={!!error} aria-describedby={mode === "password" ? "login-contact-hint" : undefined} />
          </Field>
          {mode === "password" && <p id="login-contact-hint" className="text-xs text-fg-muted">{t("phoneLoginHint")}</p>}
          {(mode === "password" || mode === "register") &&
            <Field label={auth("password")} htmlFor="password"><Input id="password" name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 8 : undefined} maxLength={200} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" /></Field>}
          {mode === "register" && <div className="flex items-start gap-2 text-xs">
            <input type="checkbox" id="agreements" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <label htmlFor="agreements">{t("agreements")} <Link href="/legal/offer" className="underline" target="_blank" rel="noopener noreferrer">{t("offer")}</Link> · <Link href="/legal/privacy" className="underline" target="_blank" rel="noopener noreferrer">{t("privacy")}</Link></label>
          </div>}
          {channels.unavailable && <div className="space-y-2 text-sm" data-testid="channel-check-failed">
            <p role="alert">{t("channelsFailed")}</p>
            <button type="button" className="min-h-10 underline" disabled={refreshing || pending} onClick={() => refresh(() => router.refresh())}>
              {refreshing ? t("checking") : t("checkAgain")}
            </button>
          </div>}
          {!channels.unavailable && mode !== "password" && !channelAvailable &&
            <p className="text-xs text-fg-muted" role="note">{contact.trim() ? t("channelDisabled") : t("channelOptions", { email: channels.email ? t("available") : t("unavailable"), sms: channels.sms ? t("available") : t("unavailable") })}</p>}
        </>
      )}
      {step !== "start" && (
        <>
          <Field label={step === "totp" ? auth("totpCode") : t("contactCode")} htmlFor="identity-code">
            <Input id="identity-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} minLength={6} pattern="[0-9]{6}" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
          </Field>
          {step === "challenge" && mode === "reset" &&
            <Field label={t("newPassword")} htmlFor="password"><Input id="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
          {step === "challenge" && mode === "reset" && resetMfa &&
            <Field label={auth("totpCode")} htmlFor="reset-mfa"><Input id="reset-mfa" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} autoFocus value={resetOtp} onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ""))} required /></Field>}
          {secret && step === "totp" && <p className="break-all text-xs text-fg-muted">{auth("totpSetup")} <code data-testid="totp-setup-secret">{secret}</code></p>}
          <button type="button" className="text-left text-xs underline" onClick={() => changeMode(mode)}>{t("startAgain")}</button>
        </>
      )}
      {error && <p className="text-xs text-danger" role="alert" aria-live={error === "rateLimit" && cooldown ? "polite" : "assertive"} data-testid="login-error">{error === "rateLimit" && cooldown
        ? t("rateLimitWait", { seconds: cooldown }) : t(error)}</p>}
      {status && <p className="text-xs text-fg-muted" role="status">{t(status)}</p>}
      <Button variant="primary" className="h-10 justify-center" loading={pending} disabled={!ready || cooldown > 0 || (step === "start" ? startDisabled : code.length !== 6 || (resetMfa && resetOtp.length !== 6))}>
        {step === "totp" || mode === "password" ? auth("signIn") : step === "challenge" ? t("confirm") : auth("getCode")}
      </Button>
      {initialMode === "password" && step === "start" && (
        <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-fg-muted">
          <button type="button" className="underline" onClick={() => changeMode(mode === "password" ? "code" : "password")}>{mode === "password" ? t("loginByCode") : t("loginByPassword")}</button>
          <Link href={identityLink("/register", next)} className="underline">{auth("signupTitle")}</Link>
          <Link href={identityLink("/reset", next)} className="underline">{auth("resetTitle")}</Link>
        </div>
      )}
      {initialMode !== "password" && <Link href={identityLink("/login", next)} className="text-xs underline">{auth("login")}</Link>}
      {step === "start" && initialMode !== "reset" && !channels.unavailable && (channels.google
        ? <Button type="button" variant="secondary" className="self-start" loading={pending} disabled={mode === "register" && !consent} onClick={() => start(async () => {
          setError(undefined);
          const result = await startGoogleIdentity(mode === "register" && consent, next).catch(() => null);
          if (!result?.ok) { setError("googleFailed"); return; }
          window.location.assign(result.authorizationUrl);
        })}>{auth("google")}</Button>
        : <p className="text-xs text-fg-faint">{t("googleUnavailable")}</p>)}
    </form>
  );
}

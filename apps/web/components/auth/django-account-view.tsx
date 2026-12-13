"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Field, Input } from "@all/ui";
import { updateIdentityProfile, requestProfileContact, verifyProfileContact, changeIdentityPassword, refreshIdentitySession, beginIdentityMfa, confirmIdentityMfa, saveIdentityPhoto, removeIdentityPhoto } from "@/lib/django-identity-actions";
import { SessionList, type SessionItem } from "@/components/settings/session-list";
import type { IdentityChannels, IdentityProfile } from "@/lib/identity-types";

export function DjangoAccountView({ profile, channels, sessions }: { profile: IdentityProfile; channels: IdentityChannels; sessions: SessionItem[] }) {
  const t = useTranslations("authCore");
  const auth = useTranslations("auth");
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [locale, setLocale] = useState<"ru" | "ky">(profile.locale === "ky" ? "ky" : "ru");
  const [appNotifications, setAppNotifications] = useState(profile.notifications);
  const [newContact, setNewContact] = useState("");
  const [contactPassword, setContactPassword] = useState("");
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState<string>();
  const [setupSecret, setSetupSecret] = useState<string>();
  const [mfaCode, setMfaCode] = useState("");
  const [photoVersion, setPhotoVersion] = useState(0);
  const [contactChallenge, setContactChallenge] = useState<string>();
  const [code, setCode] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, start] = useTransition();
  const contactChannelReady = newContact.trim().startsWith("+") ? channels.sms : channels.email;

  function run(task: () => Promise<void>) {
    start(async () => {
      setError(undefined); setNotice(undefined);
      try { await task(); } catch { setError(t("requestFailed")); }
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 p-5">
      <h1 className="font-display text-2xl">{t("account")}</h1>
      <form method="post" className="flex flex-col gap-4 rounded-lg border border-line p-4" onSubmit={(e) => {
        e.preventDefault(); run(async () => {
          const result = await updateIdentityProfile({ name, locale, notifications: appNotifications });
          if (!result.ok) { setError(result.error); return; }
          setNotice(t("saved")); router.refresh();
        });
      }}>
        <h2 className="font-display text-lg">{t("profile")}</h2>
        <Field label={t("name")} htmlFor="profile-name"><Input id="profile-name" autoComplete="name" maxLength={100} required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t("language")} htmlFor="profile-locale"><select id="profile-locale" className="h-9 rounded border border-line bg-bg px-2" value={locale} onChange={(e) => setLocale(e.target.value === "ky" ? "ky" : "ru")}><option value="ru">Русский</option><option value="ky">Кыргызча</option></select></Field>
        <fieldset className="flex flex-wrap gap-3 text-sm"><legend className="mb-2">{t("notificationPreferences")}</legend>
          <label className="flex items-center gap-2"><input type="checkbox" checked={appNotifications} onChange={(e) => setAppNotifications(e.target.checked)} />{t("appNotifications")}</label>
        </fieldset>
        <Button variant="primary" loading={pending} disabled={!name.trim()} className="self-start">{t("save")}</Button>
      </form>
      <form method="post" className="flex flex-col gap-4 rounded-lg border border-line p-4" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const photo = data.get("photo");
        if (!(photo instanceof File) || photo.size === 0 || photo.size > 1024 * 1024 || !["image/jpeg", "image/png"].includes(photo.type)) { setError(t("photoFormat")); return; }
        const form = event.currentTarget;
        run(async () => {
          const result = await saveIdentityPhoto(data);
          if (!result.ok) { setError(result.error); return; }
          form.reset(); setPhotoVersion((version) => version + 1); setNotice(t("saved")); router.refresh();
        });
      }}>
        <h2 className="font-display text-lg">{t("photo")}</h2>
        {profile.hasPhoto && <Image src={`/api/auth/photo?v=${photoVersion}`} alt={t("photo")} width={80} height={80} unoptimized className="size-20 rounded-full border border-line object-cover" />}
        <Field label={t("photoFormat")} htmlFor="profile-photo"><Input type="file" accept="image/jpeg,image/png" id="profile-photo" name="photo" required /></Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={pending}>{t("uploadPhoto")}</Button>
          {profile.hasPhoto && <Button type="button" variant="secondary" loading={pending} onClick={() => run(async () => {
            const result = await removeIdentityPhoto();
            if (!result.ok) { setError(result.error); return; }
            setNotice(t("saved")); router.refresh();
          })}>{t("deletePhoto")}</Button>}
        </div>
      </form>
      <form method="post" className="flex flex-col gap-4 rounded-lg border border-line p-4" onSubmit={(e) => {
        e.preventDefault(); run(async () => {
          if (!contactChallenge) {
            const result = await requestProfileContact(newContact, contactPassword);
            if (!result.ok) { setError(result.error); return; }
            setContactChallenge(result.challenge); setContactPassword(""); setNotice(t("deliveryConditional"));
          } else {
            const result = await verifyProfileContact(contactChallenge, code);
            if (!result.ok) { setError(result.error); return; }
            setContactChallenge(undefined); setNewContact(""); setCode(""); setNotice(t("saved")); router.refresh();
          }
        });
      }}>
        <h2 className="font-display text-lg">{t("contacts")}</h2>
        <p className="text-sm">{auth("email")}: {profile.email || "—"} {profile.email && <span className="text-xs text-fg-muted">· {t(profile.emailVerified ? "verified" : "notVerified")}</span>}</p>
        <p className="text-sm">{t("phone")}: {profile.phone || "—"} {profile.phone && <span className="text-xs text-fg-muted">· {t(profile.phoneVerified ? "verified" : "notVerified")}</span>}</p>
        {!contactChallenge ? <Field label={t("newContact")} htmlFor="new-contact"><Input id="new-contact" maxLength={254} autoComplete="off" value={newContact} onChange={(e) => setNewContact(e.target.value)} required /></Field> :
          <Field label={t("contactCode")} htmlFor="profile-contact-code"><Input id="profile-contact-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required /></Field>}
        {!contactChallenge && contactChannelReady && <Field label={t("currentPassword")} htmlFor="contact-password"><Input id="contact-password" type="password" autoComplete="current-password" maxLength={200} value={contactPassword} onChange={(e) => setContactPassword(e.target.value)} required /></Field>}
        {!contactChallenge && !contactChannelReady && <p className="text-xs text-fg-muted">{t("channelDisabled")}</p>}
        {contactChallenge && <button className="self-start text-xs underline" type="button" onClick={() => { setContactChallenge(undefined); setCode(""); }}>{t("startAgain")}</button>}
        <Button variant="secondary" loading={pending} className="self-start" disabled={contactChallenge ? code.length !== 6 : !newContact.trim() || !contactChannelReady || !contactPassword}>{contactChallenge ? t("confirm") : auth("getCode")}</Button>
      </form>
      <form method="post" className="flex flex-col gap-4 rounded-lg border border-line p-4" onSubmit={(e) => {
        e.preventDefault(); run(async () => {
          const result = await changeIdentityPassword(currentPassword, newPassword);
          if (!result.ok) { setError(result.error); return; }
          setCurrentPassword(""); setNewPassword(""); router.replace("/login"); router.refresh();
        });
      }}>
        <h2 className="font-display text-lg">{t("passwordChange")}</h2>
        <Field label={t("currentPassword")} htmlFor="current-password"><Input id="current-password" type="password" autoComplete="current-password" maxLength={200} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></Field>
        <Field label={t("newPassword")} htmlFor="new-password"><Input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={200} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></Field>
        <Button variant="secondary" loading={pending} className="self-start" disabled={!currentPassword || newPassword.length < 8}>{t("changePassword")}</Button>
      </form>
      <section aria-labelledby="account-sessions" className="flex flex-col gap-4 rounded-lg border border-line p-4">
        <h2 id="account-sessions" className="font-display text-lg">{t("security")}</h2>
        <p className="text-xs text-fg-muted">{t(profile.mfaEnabled ? "totpEnabled" : profile.mfaRequired ? "totpRequired" : "totpOptional")}</p>
        <form method="post" className="flex flex-col gap-3" onSubmit={(event) => {
          event.preventDefault(); run(async () => {
            if (!mfaChallenge) {
              const result = await beginIdentityMfa(mfaPassword);
              if (!result.ok) { setError(result.error); return; }
              setMfaChallenge(result.challenge); setSetupSecret(result.setupSecret); setMfaPassword("");
              return;
            }
            const result = await confirmIdentityMfa(mfaChallenge, mfaCode);
            if (!result.ok) { setError(result.error); return; }
            setMfaChallenge(undefined); setSetupSecret(undefined); setMfaCode(""); setNotice(t("totpVerified")); router.refresh();
          });
        }}>
          {!mfaChallenge && !profile.mfaEnabled && <Field label={t("mfaPassword")} htmlFor="mfa-password"><Input id="mfa-password" type="password" autoComplete="current-password" required maxLength={200} value={mfaPassword} onChange={(event) => setMfaPassword(event.target.value)} /></Field>}
          {mfaChallenge && <Field label={auth("totpCode")} htmlFor="account-mfa"><Input id="account-mfa" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} autoFocus value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ""))} required /></Field>}
          {mfaChallenge && setupSecret && <p className="break-all text-xs text-fg-muted">{auth("totpSetup")} <code data-testid="totp-setup-secret">{setupSecret}</code></p>}
          {mfaChallenge && <button type="button" className="self-start text-xs underline" onClick={() => { setMfaChallenge(undefined); setSetupSecret(undefined); setMfaCode(""); }}>{t("startAgain")}</button>}
          <Button variant="secondary" loading={pending} className="self-start" disabled={mfaChallenge ? mfaCode.length !== 6 : !profile.mfaEnabled && !mfaPassword}>{mfaChallenge ? t("confirm") : t(profile.mfaEnabled ? "verifyTotp" : "enrollTotp")}</Button>
        </form>
        <SessionList sessions={sessions} />
        <Button variant="secondary" loading={pending} className="self-start" onClick={() => run(async () => {
          const result = await refreshIdentitySession();
          if (!result.ok) { setError(result.error); return; }
          setNotice(t("sessionRefreshed")); router.refresh();
        })}>{t("refreshSession")}</Button>
      </section>
      {error && <p className="rounded-lg border border-line p-3 text-sm text-danger" role="alert">{error}</p>}
      {notice && <p className="rounded-lg border border-line p-3 text-sm" role="status">{notice}</p>}
    </div>
  );
}

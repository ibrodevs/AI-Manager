"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Pill } from "@all/ui";
import { revokeDjangoSessions } from "@/lib/django-session-actions";

export interface SessionItem { id: string; createdAt: string; expiresAt: string; current: boolean }

export function SessionList({ sessions }: { sessions: SessionItem[] }) {
  const t = useTranslations("settings");
  const auth = useTranslations("authCore");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const router = useRouter();
  function revoke(id?: string) {
    start(async () => {
      setError(undefined);
      const result = await revokeDjangoSessions(id);
      if (!result.ok) { setError(result.error); return; }
      if (!id || id === "current") router.replace("/login");
      router.refresh();
    });
  }
  return <div className="flex flex-col gap-3">
    <ul aria-label={t("sessions")} className="rounded-[10px] border border-line text-[13px]">{sessions.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2 last:border-0"><time className="flex-1" dateTime={s.createdAt}>{s.createdAt.slice(0, 16).replace("T", " ")} UTC</time>{s.current ? <><Pill tone="success">{t("thisDevice")}</Pill><Button size="sm" loading={pending} onClick={() => revoke("current")}>{auth("revokeCurrentSession")}</Button></> :
      <Button size="sm" loading={pending} onClick={() => revoke(s.id)}>{auth("revokeSession")}</Button>}</li>)}</ul>
    <Button loading={pending} onClick={() => revoke()}>{t("revokeAllSessions")}</Button>
    {error && <p className="text-xs text-danger" role="alert">{error}</p>}
  </div>;
}

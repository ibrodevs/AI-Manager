"use client";

import Link from "next/link";
import { navigateAfterWorkspaceChange } from "@/lib/organization-navigation";
import { useState, useTransition } from "react";
import { Button } from "@all/ui";
import { acceptOrganizationInvitation } from "@/lib/organization-actions";

export function DjangoInviteForm({ token, signedIn }: { token: string; signedIn: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const query = new URLSearchParams({ next: `/invite/${token}` });
  return <section className="space-y-4">
    <h1 className="font-display text-xl">Приглашение в компанию</h1>
    <p className="text-sm text-fg-muted">Войти в команду можно только из аккаунта с подтверждённым email, для которого собственник создал это приглашение.</p>
    {signedIn && <Button type="button" variant="primary" loading={pending} onClick={() => start(async () => {
      setError("");
      const r = await acceptOrganizationInvitation(token);
      if (!r.ok) { setError(r.error); return; }
      navigateAfterWorkspaceChange("/workspaces");
    })}>Принять приглашение</Button>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {signedIn && error ? <Link className="block text-sm underline" href="/account">Проверить контакты аккаунта</Link> : null}
    {(!signedIn || error) && <div className="flex flex-wrap gap-3 text-sm">
      <Link href={`/login?${query}`} className="underline">Войти в свой аккаунт</Link>
      <Link href={`/register?${query}`} className="underline">Создать аккаунт</Link>
    </div>}
  </section>;
}

import { notFound } from "next/navigation";
import { DjangoAccountView } from "@/components/auth/django-account-view";
import { requireSession } from "@/lib/auth";
import { djangoFetch } from "@/lib/django";
import { readIdentityChannels, readIdentityProfile } from "@/lib/django-identity-actions";
import { isDjango } from "@/lib/env";
import type { SessionItem } from "@/components/settings/session-list";

export const metadata = { title: "Личный профиль" };

export default async function AccountPage() {
  if (!isDjango) notFound();
  await requireSession();
  const [profile, channels, sessions] = await Promise.all([
    readIdentityProfile(),
    readIdentityChannels(),
    djangoFetch<SessionItem[]>("/auth/sessions/"),
  ]);
  return <DjangoAccountView profile={profile} channels={channels} sessions={sessions} />;
}

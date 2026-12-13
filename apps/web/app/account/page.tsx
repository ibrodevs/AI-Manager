import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { DjangoAccountView } from "@/components/auth/django-account-view";
import { djangoFetch, DjangoError } from "@/lib/django";
import { DJANGO_COOKIE, DJANGO_REFRESH_COOKIE } from "@/lib/django-session-cookies";
import { readIdentityChannels, readIdentityProfile } from "@/lib/django-identity-actions";
import { getPlatformAccess } from "@/lib/platform-access-actions";
import { isDjango } from "@/lib/env";
import { DEMO_IMPORT_PATH, DEMO_WORKSPACES_PATH, demoWorkspaceIntent, identityLink } from "@/lib/identity-return";
import type { SessionItem } from "@/components/settings/session-list";

export const metadata = { title: "Личный профиль" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ continue?: string }> }) {
  if (!isDjango) notFound();
  const demoImport = demoWorkspaceIntent((await searchParams).continue);
  const store = await cookies();
  if (!store.has(DJANGO_COOKIE) && !store.has(DJANGO_REFRESH_COOKIE)) redirect(identityLink("/login", demoImport ? DEMO_IMPORT_PATH : "/account"));
  const [profile, channels, sessions, platform, t] = await Promise.all([
    readIdentityProfile(),
    readIdentityChannels(),
    djangoFetch<SessionItem[]>("/auth/sessions/"),
    getPlatformAccess(),
    getTranslations("authCore"),
  ]).catch((error: unknown) => {
    if (error instanceof DjangoError && [401, 403].includes(error.status)) redirect(identityLink("/login", demoImport ? DEMO_IMPORT_PATH : "/account"));
    throw error;
  });
  return <main className="mx-auto max-w-[760px] px-4 py-6">
    <Link href={demoImport ? DEMO_WORKSPACES_PATH : "/workspaces"} className="inline-block rounded-md px-5 py-2 text-sm underline">{t("backToWorkspaces")}</Link>
    {Boolean(platform?.roles.length) && <Link href="/platform/access" className="inline-block rounded-md px-5 py-2 text-sm underline">{t("platformAccess")}</Link>}
    <DjangoAccountView profile={profile} channels={channels} sessions={sessions} />
  </main>;
}

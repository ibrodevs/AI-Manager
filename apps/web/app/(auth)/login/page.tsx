import { DjangoIdentityForm } from "@/components/auth/django-identity-form";
import { readIdentityChannels, readIdentityProfile } from "@/lib/django-identity-actions";
import { identityDestination, identityReturn } from "@/lib/identity-return";
import Link from "next/link";
import { cookies } from "next/headers";
import { DJANGO_COOKIE, DjangoError } from "@/lib/django";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { PasswordLoginForm } from "@/components/auth/password-login-form";
import { getSession } from "@/lib/auth";
import { isSupabase, isDjango, mockAuthAllowed } from "@/lib/env";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const query = await searchParams;
  const next = identityReturn(query.next);
  const googleError = query.error === "google_terms_required" || query.error === "google" ? query.error : undefined;
  if (await getSession()) redirect(isDjango ? identityDestination(next) : "/app");
  if (isDjango) {
    // Account identity is valid even without an active company membership.
    // Do not force a second login before an invite or workspace selection.
    if ((await cookies()).has(DJANGO_COOKIE)) {
      const verified = await readIdentityProfile().then(() => true, (error: unknown) => {
        if (error instanceof DjangoError && [401, 403, 404].includes(error.status)) return false;
        throw error;
      });
      if (verified) redirect(next === "/app" ? "/workspaces" : identityDestination(next));
    }
    return <DjangoIdentityForm initialMode="password" next={next} channels={await readIdentityChannels()} googleError={googleError} />;
  }
  if (isSupabase) return <PasswordLoginForm />;
  const t = await getTranslations("auth");
  if (!mockAuthAllowed) {
    return <p className="text-[13px] text-fg-muted" role="alert">{(await getTranslations("authCore"))("loginUnavailable")}</p>;
  }
  return (
    <>
      <LoginForm mock />
      <p className="mt-6 text-xs text-fg-muted">{t("noAccount")} <Link href="/signup" className="text-fg underline">{t("signup")}</Link> · <Link href="/reset" className="hover:text-fg">{t("resetTitle")}</Link></p>
    </>
  );
}

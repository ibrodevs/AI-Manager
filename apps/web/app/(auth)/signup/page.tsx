import { DjangoIdentityForm } from "@/components/auth/django-identity-form";
import { readIdentityChannels } from "@/lib/django-identity-actions";
import { identityReturn } from "@/lib/identity-return";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SignupForm } from "@/components/auth/signup-form";
import { isSupabase, isDjango } from "@/lib/env";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("signupTitle") };
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (isDjango) return <DjangoIdentityForm initialMode="register" next={identityReturn((await searchParams).next)} channels={await readIdentityChannels()} />;
  const t = await getTranslations("auth");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-2xl font-medium tracking-[-0.03em]">{t("signupTitle")}</h1>
      {isSupabase ? (
        <p className="text-[13px] text-fg-muted">{t("pilotRegistration")}</p>
      ) : (
        <>
          <p className="text-[13px] text-fg-muted">{t("signupClosed")}</p>
          <SignupForm />
        </>
      )}
      <p className="text-xs text-fg-muted">{t("haveAccount")} <Link href="/login" className="text-fg underline">{t("login")}</Link></p>
    </div>
  );
}

import { DjangoIdentityForm } from "@/components/auth/django-identity-form";
import { readIdentityChannels } from "@/lib/django-identity-actions";
import { identityReturn } from "@/lib/identity-return";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/auth/login-form";
import Link from "next/link";
import { env, isSupabase, isDjango } from "@/lib/env";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("resetTitle") };
}

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (isDjango) return <DjangoIdentityForm initialMode="reset" next={identityReturn((await searchParams).next)} channels={await readIdentityChannels()} />;
  const t = await getTranslations("auth");
  if (isSupabase) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-2xl font-medium tracking-[-0.03em]">{t("resetTitle")}</h1>
        <p className="text-[13px] text-fg-muted">{t("pilotPasswordReset")}</p>
        <Link href="/login" className="text-xs text-fg underline">{t("login")}</Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-fg-muted">{t("resetText")}</p>
      <LoginForm mock={env.DATA_SOURCE === "mock"} />
    </div>
  );
}

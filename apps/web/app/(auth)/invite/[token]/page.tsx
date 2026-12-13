import { getTranslations } from "next-intl/server";
import { InviteAccept } from "@/components/auth/invite-accept";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django";
import { getCompany } from "@/lib/data/queries";
import { DjangoInviteForm } from "@/components/auth/django-invite-form";
import { isSupabase, isDjango } from "@/lib/env";

export const metadata = { title: "Приглашение", referrer: "no-referrer" as const };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  // Приглашения в MVP не используются: аккаунты создаёт provisioning-скрипт
  if (isDjango) {
    const { token } = await params;
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.[a-zA-Z0-9_-]{24,300}$/i.test(token)) notFound();
    return <DjangoInviteForm token={token} signedIn={(await cookies()).has(DJANGO_COOKIE)} />;
  }
  if (isSupabase) notFound();
  const { token } = await params;
  const t = await getTranslations("auth");
  const expired = token.startsWith("exp");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-medium tracking-[-0.03em]">{t("inviteTitle")}</h1>
      {expired ? <p className="text-[13px] text-danger">{t("inviteExpired")}</p> : (
        <>
          <p className="text-[13px] text-fg-muted">{t("inviteText", { company: getCompany().name, role: "Сотрудник" })}</p>
          <InviteAccept token={token} />
        </>
      )}
    </div>
  );
}

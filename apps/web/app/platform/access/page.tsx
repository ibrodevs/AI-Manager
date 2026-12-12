import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlatformAccessForm } from "@/components/auth/platform-access-form";
import { getPlatformAccess } from "@/lib/platform-access-actions";

export const metadata = { title: "Доступ платформы" };

export default async function PlatformAccessPage() {
  const access = await getPlatformAccess();
  if (!access?.roles.length) notFound();
  const t = await getTranslations("platformAccess");
  return <main className="mx-auto flex max-w-[760px] flex-col gap-4 p-6">
    <Link href="/account" className="self-start text-sm underline">{t("account")}</Link>
    <h1 className="font-display text-2xl">{t("title")}</h1>
    <p className="text-sm">{t("ownRoles")}: {access.roles.map((role) => t(role)).join(", ")}</p>
    <p className="text-xs text-fg-muted">{t("noTenant")}</p>
    {access.roles.includes("platform_owner") && <PlatformAccessForm />}
  </main>;
}

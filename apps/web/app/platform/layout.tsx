import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { controlAccess } from "@/lib/platform-management";
import { LocaleSwitcher } from "@/components/public/locale-switcher";

export async function generateMetadata() {
  return { title: (await getTranslations("platformConsole"))("title") };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("platformConsole");
  const access = await controlAccess();
  if (access.state === "denied") notFound();
  if (access.state === "unavailable") return <main className="mx-auto max-w-xl p-6">
    <h1 className="text-xl">{t("title")}</h1>
    <p role="alert">{t("accessFailed")}</p>
    <Link className="underline" href="/account">{t("account")}</Link>
  </main>;
  const current = access.identity;
  const links = [
    ["sales.requests", "/platform/requests", "requests"],
    ["moderation.review", "/platform/moderation", "moderation"],
    ["support.queue", "/platform/support", "support"],
    ["plans.manage", "/platform/plans", "plans"],
    ["incidents.inspect", "/platform/incidents", "incidents"],
    ["settings.inspect", "/platform/settings", "settings"],
  ] as const;
  return <main className="mx-auto max-w-[1120px] space-y-6 p-4 sm:p-8">
    <header className="space-y-3 border-b border-line pb-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="text-sm underline" href="/account">{t("account")}</Link>
        <LocaleSwitcher />
      </div>
      <p className="text-xs uppercase tracking-widest">{t("internal")}</p>
      <p className="text-sm text-fg-muted">{current.roles.map(role => t("role." + role)).join(", ")}. {t("boundary")}</p>
      <nav className="flex flex-wrap gap-x-4 gap-y-3 text-sm underline" aria-label={t("nav")}>
        <Link href="/platform">{t("overview")}</Link><Link href="/platform/access">{t("access")}</Link>
        {current.roles.includes("platform_owner") && <Link href="/platform/demo">{t("demo")}</Link>}
        {links.filter(([capability]) => current.capabilities.includes(capability)).map(([, href, label]) => <Link key={href} href={href}>{t(label)}</Link>)}
      </nav>
    </header>
    {children}
  </main>;
}

import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { getCompany, getBranches, getNumbers, getMembers, getNotificationPrefs, getApiKeys, getAudit } from "@/lib/data/repo";
import { SettingsView } from "@/components/settings/settings-view";
import { isDjango } from "@/lib/env";
import { djangoFetch } from "@/lib/django";
import type { SessionItem } from "@/components/settings/session-list";
import Link from "next/link";
import { getOrgBranches, getOrgCompany, getOrgOptions } from "@/lib/organization";
import { CompanyArchive, CompanyForm } from "@/components/organization/company-manager";
import { BranchesManager } from "@/components/organization/branches-manager";
import { TABS, type Tab } from "@/components/settings/tabs";

export const metadata = { title: "Настройки" };

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ tab: string }>; searchParams: Promise<{ search?: string; offset?: string }> }) {
  const s = await requireSession();
  if (isDisabledInMvp("settings")) return <MvpDisabled />;
  if (s.member.role === "staff" || s.member.role === "accountant") redirect("/app");
  const { tab } = await params;
  if (!TABS.includes(tab as Tab)) notFound();
  if (isDjango && tab === "notifications") redirect("/app/notifications");
  let organizationPanel;
  if (isDjango && tab === "company") {
    const orgCompany = await getOrgCompany(s.companyId);
    organizationPanel = <section className="space-y-4">
      <Link className="text-sm underline" href="/workspaces">Открыть список компаний</Link>
      <CompanyForm key={orgCompany.id} company={orgCompany} />
      <CompanyArchive company={orgCompany} />
    </section>;
  }
  if (isDjango && tab === "branches") {
    const q = await searchParams;
    const search = typeof q.search === "string" ? q.search : "";
    const n = Number(q.offset);
    const offset = Number.isSafeInteger(n) && n > 0 ? Math.min(n, 1_000_000) : 0;
    const canManage = s.member.role === "owner";
    const [page, options] = await Promise.all([getOrgBranches(search, offset, canManage), canManage ? getOrgOptions() : Promise.resolve(undefined)]);
    organizationPanel = <BranchesManager companyId={s.companyId} page={page} options={options} canManage={canManage} search={search} offset={offset} />;
  }
  const [company, branches, numbers, members, prefs, apiKeys, audit, sessions, locale] = await Promise.all([
    getCompany(s), getBranches(s), getNumbers(s), getMembers(s), getNotificationPrefs(s), getApiKeys(s),
    s.member.role === "owner" ? getAudit(s) : Promise.resolve([]),
    isDjango && tab === "security" ? djangoFetch<SessionItem[]>("/auth/sessions/") : Promise.resolve(undefined),
    getLocale(),
  ]);
  return (
    <>{isDjango&&<nav aria-label="Дополнительные разделы" className="mb-4 flex flex-wrap gap-3 px-2 text-sm"><a className="underline" href="/app/support">Поддержка</a>{s.member.role==="owner"&&<a className="underline" href="/app/moderation">Модерация компании</a>}<a className="underline" href="/app/billing">Тариф и лимиты</a></nav>}
    <SettingsView widgetSettings={isDjango} organizationPanel={organizationPanel} tab={tab as Tab} company={company} branches={branches} numbers={numbers} members={members} prefs={prefs}
      apiKeys={apiKeys} audit={audit} sessions={sessions} me={s.member} isOwner={s.member.role === "owner"} locale={locale} /></>
  );
}

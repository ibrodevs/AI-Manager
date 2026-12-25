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
import { TABS, type Tab } from "@/components/settings/tabs";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.settings");

export default async function SettingsPage({ params }: { params: Promise<{ tab: string }> }) {
  const s = await requireSession();
  if (isDisabledInMvp("settings")) return <MvpDisabled />;
  if (s.member.role === "staff" || s.member.role === "accountant") redirect("/app");
  const { tab } = await params;
  if (!TABS.includes(tab as Tab)) notFound();
  const [company, branches, numbers, members, prefs, apiKeys, audit, sessions, locale] = await Promise.all([
    getCompany(s), getBranches(s), getNumbers(s), getMembers(s), getNotificationPrefs(s), getApiKeys(s),
    s.member.role === "owner" ? getAudit(s) : Promise.resolve([]),
    isDjango && tab === "security" ? djangoFetch<SessionItem[]>("/auth/sessions/") : Promise.resolve(undefined),
    getLocale(),
  ]);
  return (
    <SettingsView tab={tab as Tab} company={company} branches={branches} numbers={numbers} members={members} prefs={prefs}
      apiKeys={apiKeys} audit={audit} sessions={sessions} me={s.member} isOwner={s.member.role === "owner"} locale={locale} />
  );
}

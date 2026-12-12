import { getLocale } from "next-intl/server";
import { AppShell } from "@/components/shell/app-shell";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getCompany, getBranches, getSidebarStats, getNotifications, getMembers, MVP_DISABLED } from "@/lib/data/repo";
import { listConversations, getUsage, getCurrentPlan, getIntegrations } from "@/lib/data/repo";
import { env, isDjango, isSupabase, mockAuthAllowed } from "@/lib/env";

export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const role = s.member.role;
  const canSeeBilling = can(role, "view_billing");
  // Navigation does not need the full 500-row leads list or the entire
  // questionnaire: load only its badges and flags. Demo user switching is mock-only.
  const [company, branches, sidebar, notifications, members, locale, usage, integrations, plan, conversations] = await Promise.all([
    getCompany(s), getBranches(s), getSidebarStats(s, role !== "staff" && role !== "accountant"),
    getNotifications(s), mockAuthAllowed ? getMembers(s) : Promise.resolve([]), getLocale(),
    isSupabase || (isDjango && !canSeeBilling) ? Promise.resolve(null) : getUsage(s),
    isSupabase || (role !== "owner" && role !== "admin") ? Promise.resolve([]) : getIntegrations(s),
    isSupabase || (isDjango && !canSeeBilling) ? Promise.resolve(null) : getCurrentPlan(s),
    isSupabase || role === "accountant" ? Promise.resolve([]) : listConversations(s),
  ]);
  // Недоступные разделы скрыты (раздел 05); в Hackathon MVP — ещё и разделы без базы
  const hidden: string[] = isSupabase ? [...MVP_DISABLED] : [];
  if (role === "accountant") hidden.push("overview", "calls", "leads", "inbox", "calendar", "contacts", "knowledge", "assistant", "analytics", "integrations", "team", "settings");
  if (role === "staff") hidden.push("knowledge", "assistant", "integrations", "team", "billing", "settings", "analytics");
  if (isDjango && role === "staff") hidden.push("overview");
  if (role === "admin") hidden.push("billing", "team");

  // Тариф, минуты и интеграции в Supabase MVP не показываем.
  const broken = integrations.find((i) => i.status === "error" || i.status === "reconnect");

  return (
    <AppShell
      company={{ name: company.name, branches: branches.map((b) => ({ id: b.id, name: b.name })) }}
      member={{ name: s.member.name, role, userId: s.userId }}
      canToggleAi={can(role, "toggle_ai")}
      aiMode={company.aiMode}
      minutesLeft={usage ? Math.max(0, usage.minutesTotal - usage.minutesUsed) : 0}
      planName={plan?.name ?? ""}
      counts={{
        chats: conversations.filter((c) => c.needsHuman && c.state !== "closed").length,
        leads: sidebar.newUnassignedLeads,
        unanswered: sidebar.unansweredCount,
      }}
      notifications={notifications}
      banners={{ limitPct: usage ? (usage.minutesUsed / usage.minutesTotal) * 100 : 0, integrationError: broken?.key, support: s.supportMode, kbLow: sidebar.kbLow }}
      django={isDjango}
      mock={mockAuthAllowed}
      mvp={isSupabase}
      demoEnv={env.DEMO_ENVIRONMENT === "1"}
      locale={locale}
      demoUsers={mockAuthAllowed ? members.filter((m) => !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name, role: m.role })) : []}
      hidden={hidden}
    >
      {children}
    </AppShell>
  );
}

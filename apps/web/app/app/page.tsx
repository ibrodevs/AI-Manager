import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getOverview, getMembers } from "@/lib/data/repo";
import { readOwnerSetup } from "@/components/overview/owner-setup";
import { Overview } from "@/components/overview/overview";
import { isDjango, isSupabase } from "@/lib/env";

export default async function OverviewPage() {
  const s = await requireSession();
  if (s.member.role === "accountant") redirect("/app/billing");
  if (isDjango && s.member.role === "staff") redirect("/app/leads");
  const [data, members] = await Promise.all([getOverview(s), getMembers(s)]);
  return <Overview key={s.companyId} ownerSetup={isDjango && s.member.role === "owner" ? readOwnerSetup(data) : undefined} data={data} members={members.filter((m) => m.role !== "accountant" && !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name }))} integrationCount={0} me={s.userId} mvp={isSupabase} canKb={s.member.role !== "staff"} canBilling={s.member.role === "owner"} />;
}

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getBranches, getMembers, getNumbers, getOverview } from "@/lib/data/repo";
import { Overview } from "@/components/overview/overview";
import { isSupabase } from "@/lib/env";

export default async function OverviewPage() {
  const s = await requireSession();
  if (s.member.role === "accountant") redirect("/app/billing");
  // Настройки номеров сервер отдаёт только собственнику и админу; без них обзор остаётся рабочим
  const manages = s.member.role === "owner" || s.member.role === "admin";
  const [data, members, numbers, branches] = await Promise.all([
    getOverview(s), getMembers(s), manages && !isSupabase ? getNumbers(s).catch(() => undefined) : undefined, manages && !isSupabase ? getBranches(s).catch(() => []) : [],
  ]);
  return <Overview data={data} members={members.filter((m) => m.role !== "accountant" && !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name }))} me={s.userId}
    numbers={numbers?.map((n) => ({ id: n.id, e164: n.e164, receive: n.receive, noAnswerSeconds: n.noAnswerSeconds, connectionStatus: n.connectionStatus, branch: branches.find((b) => b.id === n.branchId)?.name }))}
    mvp={isSupabase} canEdit={can(s.member.role, "edit_leads")} canKb={s.member.role !== "staff"} canBilling={s.member.role === "owner"} />;
}

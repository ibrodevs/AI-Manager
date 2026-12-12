import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { can } from "@/lib/permissions";
import { getMembers, getBranches } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { getOrgAudit, getOrgInvitations, getOrgMembers, getOrgOptions } from "@/lib/organization";
import { TeamManager } from "@/components/organization/team-manager";
import { TeamView } from "@/components/team/team-view";

export const metadata = { title: "Команда" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ search?: string; offset?: string; view?: string }> }) {
  const s = await requireSession();
  if (isDisabledInMvp("team")) return <MvpDisabled />;
  if (!can(s.member.role, "manage_team")) redirect("/app");
  if (isDjango) {
    const q = await searchParams;
    const search = typeof q.search === "string" ? q.search : "";
    const n = Number(q.offset);
    const offset = Number.isSafeInteger(n) && n > 0 ? Math.min(n, 1_000_000) : 0;
    const view = q.view === "invitations" || q.view === "audit" ? q.view : "members";
    const choices = getOrgOptions();
    if (view === "invitations") {
      const [page, options] = await Promise.all([getOrgInvitations(search, offset), choices]);
      return <TeamManager companyId={s.companyId} data={{ view, page }} options={options} search={search} offset={offset} />;
    }
    if (view === "audit") {
      const [page, options] = await Promise.all([getOrgAudit(search, offset), choices]);
      return <TeamManager companyId={s.companyId} data={{ view, page }} options={options} search={search} offset={offset} />;
    }
    const [page, options] = await Promise.all([getOrgMembers(search, offset), choices]);
    return <TeamManager companyId={s.companyId} data={{ view, page }} options={options} search={search} offset={offset} />;
  }
  const [members, branches] = await Promise.all([getMembers(s), getBranches(s)]);
  return <TeamView members={members} branches={branches.map((b) => ({ id: b.id, name: b.name }))} />;
}

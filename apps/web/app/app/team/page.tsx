import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { can } from "@/lib/permissions";
import { getMembers, getBranches } from "@/lib/data/repo";
import { TeamView } from "@/components/team/team-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.team");

export default async function TeamPage() {
  const s = await requireSession();
  if (isDisabledInMvp("team")) return <MvpDisabled />;
  if (!can(s.member.role, "manage_team")) redirect("/app");
  const [members, branches] = await Promise.all([getMembers(s), getBranches(s)]);
  return <TeamView members={members} branches={branches.map((b) => ({ id: b.id, name: b.name }))} />;
}

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { getMembers, listConversations } from "@/lib/data/repo";
import { env } from "@/lib/env";
import { InboxView } from "@/components/inbox/inbox-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.inbox");

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (isDisabledInMvp("inbox")) return <MvpDisabled />;
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  const [conversations, members] = await Promise.all([listConversations(s), getMembers(s)]);
  return <InboxView conversations={conversations} members={members.map((m) => ({ userId: m.userId, name: m.name }))} me={s.userId} openId={sp.open} canSimulate={env.DATA_SOURCE !== "supabase"} />;
}

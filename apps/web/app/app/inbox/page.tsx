import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { listConversations } from "@/lib/data/repo";
import { env, isDjango } from "@/lib/env";
import { djangoFetch, DjangoError } from "@/lib/django";
import { CommunicationsInbox } from "@/components/communications/inbox-view";
import { isInboxId, type InboxDetail, type InboxMember, type InboxPage } from "@/lib/communications-inbox-types";
import { InboxView } from "@/components/inbox/inbox-view";

export const metadata = { title: "Чаты" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (isDisabledInMvp("inbox")) return <MvpDisabled />;
  if (s.member.role === "accountant") redirect("/app/billing");
  const sp = await searchParams;
  if(isDjango){
    const open=isInboxId(sp.open)?sp.open:undefined;
    const [initial,people,selected]=await Promise.all([
      djangoFetch<InboxPage>("/communications/inbox/?limit=25"),
      djangoFetch<{items:InboxMember[]}>("/communications/inbox/assignees/"),
      open?djangoFetch<InboxDetail>(`/communications/inbox/${open}/`).catch(e=>{
        if(e instanceof DjangoError&&e.status===404)return null;
        throw e;
      }):null,
    ]);
    return <CommunicationsInbox initial={initial} initialDetail={selected} people={people.items} me={s.userId} role={s.member.role}/>;
  }
  return <InboxView conversations={await listConversations(s)} me={s.userId} openId={sp.open} canSimulate={env.DATA_SOURCE !== "supabase" && process.env.NODE_ENV !== "production" && env.DEMO_ENVIRONMENT === "1"} />;
}

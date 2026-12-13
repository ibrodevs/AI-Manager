import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDjango } from "@/lib/env";
import { can } from "@/lib/permissions";
import { getQuestionnaire } from "@/lib/data/repo";
import { KnowledgeView } from "@/components/knowledge/knowledge-view";

export const metadata = { title: "База знаний" };

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant" || s.member.role === "staff") redirect("/app");
  const sp = await searchParams;
  return (
    <>
    {isDjango && s.member.role === "owner" && <Link className="mb-3 inline-flex text-sm underline" href="/app/demo-import">Перенести данные веб-демо в анкету</Link>}
    <KnowledgeView django={isDjango} q={await getQuestionnaire(s)} canEdit={can(s.member.role, "edit_questionnaire", s.member.permissions)} canPublish={can(s.member.role, "publish")}
      initialBlock={sp.block ? Number(sp.block) : undefined} unansweredId={sp.unanswered} />
    </>
  );
}

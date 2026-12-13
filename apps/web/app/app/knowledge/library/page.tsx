import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isDjango } from "@/lib/env";
import { djangoFetch, DjangoError } from "@/lib/django";
import { KnowledgeLibrary } from "@/components/knowledge/knowledge-library";
import type { Entry, Change } from "@/lib/knowledge-business-types";

export async function generateMetadata() {
  return { title: (await getTranslations("knowledgeLibrary"))("title") };
}
async function read<T>(path:string):Promise<T> {
  try { return await djangoFetch<T>(path); }
  catch (error) {
    if (!(error instanceof DjangoError) || error.status!==503) throw error;
    return djangoFetch<T>(path);
  }
}
export default async function KnowledgeLibraryPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  if(!isDjango) notFound();
  const session=await requireSession();
  if(!["owner","admin"].includes(session.member.role)) redirect("/app");
  const input=await searchParams;
  const filters:Record<string,string>={};
  for(const key of ["q","category","tag","kind","archive","page"]) {
    if(typeof input[key]==="string") filters[key]=input[key].slice(0,120);
  }
  const [{items,page,next,count},{items:history}]=await Promise.all([
    read<{items:Entry[];page:number;next:number|null;count:number}>(`/business/knowledge/entries/?${new URLSearchParams(filters)}`),
    read<{items:Change[]}>("/business/knowledge/history/"),
  ]);
  return <KnowledgeLibrary companyId={session.companyId} memberId={session.member.id} key={session.companyId + ":" + session.member.id + ":" + new URLSearchParams(filters).toString()} entries={items} page={page} next={next} count={count} filters={filters} history={history} canEdit={can(session.member.role,"edit_questionnaire",session.member.permissions)}/>;
}

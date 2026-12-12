import { requireSession } from "@/lib/auth";
import { supportFetch } from "@/lib/support";
import type { SupportArticle } from "@/lib/support-types";
import { SupportHelpView } from "@/components/platform5/support-view";

export const metadata={title:"Справочные материалы"};
export default async function Page({searchParams}:{searchParams:Promise<{search?:string}>}){
  await requireSession();
  const query=(await searchParams).search?.slice(0,100)||"";
  const {articles}=await supportFetch<{articles:SupportArticle[]}>(`help/?search=${encodeURIComponent(query)}`,"client");
  return <SupportHelpView articles={articles}/>;
}

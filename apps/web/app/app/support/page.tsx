import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { DjangoError } from "@/lib/django";
import { isDjango } from "@/lib/env";
import { supportFetch } from "@/lib/support";
import { supportUUID,type SupportDetail,type SupportPage } from "@/lib/support-types";
import { SupportView } from "@/components/platform5/support-view";

export const metadata={title:"Поддержка"};
export default async function Page({searchParams}:{searchParams:Promise<{open?:string}>}){
  if(!isDjango)notFound();
  await requireSession();
  const q=await searchParams;
  const [initial,first]=await Promise.all([
    supportFetch<SupportPage>("client/?limit=25","client"),
    supportUUID(q.open)?supportFetch<SupportDetail>(`client/${q.open}/`,"client").catch(e=>{
      if(e instanceof DjangoError&&e.status===404)return null;throw e;
    }):null,
  ]);
  return <SupportView side="client" initial={initial} first={first} people={[]}/>;
}

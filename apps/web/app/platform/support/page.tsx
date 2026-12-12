import { notFound } from "next/navigation";
import { currentControl } from "@/lib/platform-management";
import { supportFetch } from "@/lib/support";
import type { Specialist,SupportPage } from "@/lib/support-types";
import { SupportView } from "@/components/platform5/support-view";

export const metadata={title:"Очередь поддержки"};
export default async function Page(){
  const current=await currentControl();
  if(!current?.capabilities.includes("support.queue"))notFound();
  const [initial,people]=await Promise.all([
    supportFetch<SupportPage>("internal/?limit=25","internal"),
    supportFetch<{items:Specialist[]}>("specialists/","internal"),
  ]);
  return <SupportView side="internal" initial={initial} people={people.items}/>;
}

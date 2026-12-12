import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDjango } from "@/lib/env";
import { djangoFetch } from "@/lib/django";
import { SyncPanel, type Card } from "@/components/communications/sync-panel";
export default async function SyncPage(){
 const session=await requireSession();
 if(!isDjango || !["admin","owner"].includes(session.member.role))redirect("/app");
 const result=await djangoFetch<{items:Card[]}>("/communications/sync/").catch(()=>null);
 return <section className="mx-auto grid max-w-3xl gap-5 p-6"><h1 className="text-2xl font-semibold">Внешние системы и синхронизация</h1>{result?<SyncPanel initial={result.items}/>:<p role="alert">Нет доступа к интеграциям или сервер недоступен. Обращение не отправлено.</p>}</section>
}

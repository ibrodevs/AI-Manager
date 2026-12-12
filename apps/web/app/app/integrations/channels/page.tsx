import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { djangoFetch } from "@/lib/django";
import { env, isDjango } from "@/lib/env";
import { OfficialChannelsSettings } from "@/components/integrations/official-channels-settings";
import type { ChannelBinding } from "@/lib/official-channel-types";

export const metadata={title:"Официальные каналы сообщений"};

export default async function OfficialChannelsPage() {
  if(!isDjango) notFound();
  const session=await requireSession();
  if(!["owner","admin"].includes(session.member.role)) redirect("/app");
  const result=await djangoFetch<{items:ChannelBinding[]}>("/communications/channels/").catch(()=>null);
  return <section className="min-h-0 flex-1 overflow-auto p-5">
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <Link href="/app/integrations" className="text-sm underline">Все интеграции</Link>
      <h1 className="font-display text-2xl">Официальные каналы сообщений</h1>
      <p className="text-sm text-fg-muted">Настройка не подтверждает доставку. Входящее сообщение, принятие ответа провайдером и доставка получателю — разные состояния. Используйте только выделенный тестовый аккаунт и разрешённого получателя.</p>
      {result ? <OfficialChannelsSettings rows={result.items} canManage={session.member.role==="owner"} apiOrigin={new URL(env.DJANGO_API_URL).origin}/> :
        <p role="alert" className="text-sm text-danger">Не удалось прочитать состояние каналов. Подключение не подтверждено.</p>}
    </div>
  </section>;
}

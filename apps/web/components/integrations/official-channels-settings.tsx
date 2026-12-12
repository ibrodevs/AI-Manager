"use client";
import { useState,useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Pill } from "@all/ui";
import { connectOfficialChannel, disconnectOfficialChannel } from "@/lib/official-channel-actions";
import { OFFICIAL_CHANNELS, type ChannelBinding } from "@/lib/official-channel-types";

const labels:Record<ChannelBinding["status"],string>={
  disconnected:"Не подключён", awaiting_webhook:"Ожидает проверки webhook", webhook_challenged:"Callback подтверждён; ожидаем сообщение",
  verified_inbound:"Входящее подтверждено", blocked:"Хранилище недоступно",
};

export function OfficialChannelsSettings({rows,canManage,apiOrigin}:{rows:ChannelBinding[];canManage:boolean;apiOrigin:string}) {
  return <div className="grid gap-3">{rows.map(item=><ChannelSettings item={item} key={item.provider} apiOrigin={apiOrigin} canManage={canManage}/>)}</div>;
}
function ChannelSettings({item,canManage,apiOrigin}:{item:ChannelBinding;canManage:boolean;apiOrigin:string}) {
  const router=useRouter();
  const [busy,start]=useTransition();
  const [editing,setEditing]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const {provider}=item;
  const meta=provider==="whatsapp"||provider==="facebook"||provider==="instagram";
  const title=OFFICIAL_CHANNELS[provider];
  return <section className="grid gap-2 rounded-lg border border-line p-4">
    <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{title.label}</h2><Pill tone={item.status==="verified_inbound"?"success":item.status==="blocked"?"warning":"neutral"}>{labels[item.status]}</Pill></div>
    {item.accountId&&<p className="text-xs">{title.account}: {item.accountId}</p>}
    {item.webhookPath&&<p className="text-xs">Адрес официального webhook: <code className="break-all">{new URL(item.webhookPath,apiOrigin).toString()}</code></p>}
    {item.inboundAt&&<p className="text-xs">Последнее подтверждённое входящее: <time dateTime={item.inboundAt}>{item.inboundAt.slice(0,16).replace("T"," ")} UTC</time>.</p>}
    <p className="text-xs text-fg-muted">{item.outboundEnabled?"Ручной ответ разрешён; доставка требует отдельного подтверждения.":"Исходящая доставка не подтверждена и не разрешена."}</p>
    {notice&&<p role="status" className="text-xs">{notice}</p>}
    {error&&<p role="alert" className="text-xs text-danger">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={()=>router.refresh()}>Проверить состояние</Button>
      {canManage&&<Button size="sm" type="button" onClick={()=>{setEditing(!editing);setError("");}}>{editing?"Отмена":"Настроить"}</Button>}
      {canManage&&item.id&&<Button size="sm" variant="danger" loading={busy} onClick={()=>{
        if(!window.confirm("Отключить канал в кабинете? Подписку в панели провайдера нужно удалить отдельно."))return;
        start(async()=>{setError("");const result=await disconnectOfficialChannel(provider);
          if(!result.ok){setError(result.error);return;}
          setEditing(false);setNotice("Канал отключён в кабинете.");router.refresh();
        });
      }}>Отключить</Button>}
    </div>
    {editing&&canManage&&<form autoComplete="off" className="grid gap-2" onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const data=new FormData(form);
      start(async()=>{
        setNotice("");setError("");
        const result=await connectOfficialChannel(provider,data);
        if(!result.ok){setError(result.error);return;}
        form.reset();setEditing(false);setNotice("Конфигурация сохранена. Следующий шаг — подтвердить webhook у провайдера.");router.refresh();
      });
    }}>
      <Field htmlFor={`${provider}-account`} label={title.account}><Input id={`${provider}-account`} name="accountId" defaultValue={item.accountId} type="text" inputMode="numeric" pattern="[1-9][0-9]{0,39}" required /></Field>
      <Field htmlFor={`${provider}-token`} label="Токен официального API"><Input id={`${provider}-token`} name="token" type="password" autoComplete="new-password" maxLength={800} required /></Field>
      <Field htmlFor={`${provider}-verify`} label={title.verification}><Input id={`${provider}-verify`} name="verificationSecret" type="password" autoComplete="new-password" minLength={16} maxLength={160} required /></Field>
      {meta&&<Field htmlFor={`${provider}-signing`} label="App Secret Meta"><Input id={`${provider}-signing`} name="signingSecret" type="password" autoComplete="new-password" minLength={16} maxLength={160} required /></Field>}
      {provider==="vk"&&<Field htmlFor="vk-confirm-code" label="Код подтверждения Callback API"><Input id="vk-confirm-code" name="confirmationCode" type="password" autoComplete="new-password" maxLength={160} required /></Field>}
      <Button loading={busy} variant="primary" className="self-start">Сохранить закрытую конфигурацию</Button>
    </form>}
  </section>;
}

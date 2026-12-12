"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition, type FormEvent } from "react";
import { Button, Input, Select, Textarea } from "@all/ui";
import { markNotificationRead, readNotificationPage, saveNotificationPreference, saveNotificationRule } from "@/lib/communication-notification-actions";
import { CHANNEL_NAMES, CHANNELS, DELIVERY, ROLES, type FeedRow, type HistoryRow, type NotificationSettings, type Rule, type WorkerHealth } from "@/lib/communication-notification-types";
import { FormField } from "@/components/organization/organization-fields";

type Initial={feed:FeedRow[];history:HistoryRow[];settings:NotificationSettings;worker:WorkerHealth};
const cleanLink=(href:string)=>/^\/(?:app(?:\/|$)|onboarding(?:\/|$))/.test(href);
const resultNames:Record<string,string>={
  in_app_saved:"Доступно в кабинете; отметка «прочитано» отдельно.",
  external_notification_provider_unconfigured:"Внешний сервис не настроен; отправки не было.",
  recipient_opted_out_or_access_revoked:"Получатель отказался или потерял доступ.",
  notification_rule_disabled:"Правило отключено.",
};
const renderDate=(value:string)=>new Date(value).toLocaleString("ru");
function Choices({choices,name,selected}:{choices:Record<string,string>;name:string;selected:string[]}) {
  return <div className="flex flex-wrap gap-3">{Object.entries(choices).map(([value,label])=>
    <label key={value} className="flex items-center gap-1"><input type="checkbox" name={name} value={value} defaultChecked={selected.includes(value)}/>{label}</label>)}</div>;
}
export function CommunicationNotifications({companyId,initial}:{companyId:string;initial:Initial}) {
  const [settings,setSettings]=useState(initial.settings);
  const [feed,setFeed]=useState(initial.feed);
  const [history,setHistory]=useState(initial.history);
  const [worker,setWorker]=useState(initial.worker);
  const [event,setEvent]=useState(initial.settings.events[0]!.event);
  const [pending,start]=useTransition();
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const refresh=useCallback(async()=>{
    const data=await readNotificationPage(companyId);
    if (!data.ok) return false;
    setFeed(data.feed); setHistory(data.history); setWorker(data.worker);
    return true;
  },[companyId]);
  useEffect(()=>{
    let busy=false;
    const interval=setInterval(async ()=>{
      if (busy || document.visibilityState!=="visible") return;
      busy=true;
      try { await refresh(); } finally { busy=false; }
    },4000);
    return ()=>clearInterval(interval);
  },[refresh]);
  const preference=settings.events.find(row=>row.event===event)!;
  const rule=settings.rules.find(row=>row.event===event);
  const activityStatus=(e:string)=>settings.events.find(r=>r.event===e)?.label ?? e;
  function save(eventObject:FormEvent<HTMLFormElement>, formType:"preferences"|"rules") {
    eventObject.preventDefault();
    const form=new FormData(eventObject.currentTarget);
    start(async ()=>{
      setError(""); setNotice("");
      const selected=form.getAll("channels").map(String);
      const response=formType==="preferences" ? await saveNotificationPreference(companyId,event,selected) : await saveNotificationRule(companyId,{
        event, channels:selected, enabled:form.get("enabled")==="on",
        title:String(form.get("title")??""),body:String(form.get("body")??""),
        roles:form.getAll("roles").map(String),recipients:form.getAll("recipients").map(Number),
      });
      if (!response.ok) { setError(response.error); return; }
      setSettings(response.data); setNotice("Настройки сохранены.");
    });
  }
  return <section className="overflow-auto p-4 md:p-6">
    <h1 className="font-display text-2xl">Уведомления</h1>
    <p className="mt-1 text-sm text-fg-muted">В кабинете уведомления сохраняются без внешнего сервиса. Email, Telegram, SMS и Push пока не настроены.</p>
    <p className="mt-1 text-xs text-fg-muted">Фоновая обработка: {worker.state==="healthy" ? "работает" :worker.state==="degraded"?"частичная ошибка":"нет свежего сигнала"}. {worker.checkedAt && `Проверка: ${renderDate(worker.checkedAt)}`}</p>
    {error&&<p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    {notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <section aria-label="Лента уведомлений" className="rounded-xl border border-line p-4">
        <h2 className="font-semibold">Лента</h2>
        {!feed.length&&<p className="mt-2 text-sm text-fg-muted">Новых сообщений в кабинете нет.</p>}
        <ul className="divide-y divide-line">{feed.map(row=><li key={row.id} className="space-y-2 py-3 text-sm">
          <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{row.title}</p><p className="text-fg-muted">{row.body}</p></div><time className="shrink-0 text-xs text-fg-muted" dateTime={row.createdAt}>{renderDate(row.createdAt)}</time></div>
          {cleanLink(row.href)&&<Link className="underline" href={row.href}>Открыть раздел</Link>}
          {row.readAt?<p className="text-xs text-fg-muted">Прочитано</p>:<Button size="sm" variant="secondary" onClick={()=>start(async()=>{
            const data=await markNotificationRead(companyId,[row.id]); if(data.ok) await refresh(); else setError(data.error);
          })}>Отметить прочитанным</Button>}
        </li>)}</ul>
      </section>
      <section className="space-y-4 rounded-xl border border-line p-4">
        <h2 className="font-semibold">Настройки уведомлений</h2>
        {settings.accountOptOut&&<p className="text-sm text-fg-muted">Уведомления отключены настройкой всего аккаунта. <Link href="/account" className="underline">Открыть профиль</Link>.</p>}
        <FormField label="Тип события">{id=><Select id={id} value={event} onChange={e=>setEvent(e.target.value)}>
          {settings.events.map(e=><option key={e.event} value={e.event}>{e.label}</option>)}</Select>}</FormField>
        <form aria-label="Мои согласия на получение" key={"personal-"+event} onSubmit={e=>save(e,"preferences")} className="space-y-2 text-sm">
          <h3 className="font-medium">Мои согласия на получение</h3>
          <p className="text-xs text-fg-muted">Согласие сохраняется отдельно от подключения внешнего канала.</p>
          <Choices choices={Object.fromEntries(CHANNELS.map(c=>[c,CHANNEL_NAMES[c]!]))} name="channels" selected={preference.channels}/>
          <Button size="sm" type="submit" variant="primary" loading={pending}>Сохранить мои настройки</Button>
        </form>
        {settings.canManage&&rule&&<RuleEditor key={event} rule={rule} recipients={settings.recipients} pending={pending} onSubmit={e=>save(e,"rules")}/>}
      </section>
    </div>
    <section aria-label="История уведомлений" className="mt-5 rounded-xl border border-line p-4">
      <h2 className="font-semibold">История доставки моих уведомлений</h2>
      <p className="mt-1 text-xs text-fg-muted">«Принято» означает подтверждение провайдера. «Доставлено» требует отдельного подтверждения.</p>
      {!history.length&&<p className="mt-2 text-sm text-fg-muted">История пуста.</p>}
      <ul className="divide-y divide-line">{history.map(row=><li key={row.eventId} className="py-3 text-sm">
        <details><summary>{activityStatus(row.event)} · {CHANNEL_NAMES[row.channel]} · {DELIVERY[row.status]??row.status} · {renderDate(row.updatedAt)}</summary>
          <p className="mt-1 text-xs">ID события: {row.eventId} · попыток: {row.attempts}</p>
          {resultNames[row.resultCode]&&<p className="mt-1 text-xs">{resultNames[row.resultCode]}</p>}
          <ul className="mt-1 list-disc pl-4 text-xs">{row.transitions.map((transition,i)=>
            <li key={i}>{renderDate(transition.at)}: {DELIVERY[transition.status]??transition.status}</li>)}</ul>
        </details>
      </li>)}</ul>
    </section>
  </section>;
}
function RuleEditor({rule,recipients,onSubmit,pending}:{rule:Rule;recipients:NotificationSettings["recipients"];onSubmit:(e:FormEvent<HTMLFormElement>)=>void;pending:boolean}) {
  return <form onSubmit={onSubmit} className="space-y-3 border-t border-line pt-3 text-sm">
    <h3 className="font-medium">Правило компании</h3>
    <label className="flex gap-2"><input type="checkbox" name="enabled" defaultChecked={rule.enabled}/>Включено</label>
    <FormField label="Заголовок шаблона">{id=><Input id={id} name="title" defaultValue={rule.title} maxLength={160} required/>}</FormField>
    <FormField label="Текст шаблона">{id=><Textarea id={id} name="body" defaultValue={rule.body} maxLength={1000} required rows={2}/>}</FormField>
    <fieldset><legend>Роли-получатели</legend><Choices choices={ROLES} name="roles" selected={rule.roles}/></fieldset>
    <fieldset><legend>Выбранные сотрудники</legend><Choices choices={Object.fromEntries(recipients.map(e=>[e.id,e.label]))} name="recipients" selected={rule.recipients.map(String)}/></fieldset>
    <fieldset><legend>Каналы правила</legend><Choices choices={Object.fromEntries(CHANNELS.map(c=>[c,CHANNEL_NAMES[c]!]))} name="channels" selected={rule.channels}/></fieldset>
    <Button size="sm" type="submit" variant="primary" loading={pending}>Сохранить правило</Button>
  </form>;
}

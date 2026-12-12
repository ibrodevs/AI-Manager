"use client";

import {useEffect,useState,useSyncExternalStore} from "react";
import Link from "next/link";
import {Button,Input,PageHeader,Pill,Textarea} from "@all/ui";
import {callbackPhone,exportPhone,notePhone,phoneDetails,phoneJournal,phonePolicies,savePhonePolicy,updatePhone} from "@/lib/phone-actions";
import type {PhoneDetails,PhoneList,PhonePolicyList,PhoneRow} from "./phone-types";

const directionNames:Record<string,string>={inbound:"Входящий",outbound:"Исходящий",unknown:"Не указано"};
const names:Record<string,string>={missed:"Пропущен",failed:"Сорван",transferred:"Переведён",completed:"Завершён",ongoing:"В обработке",unknown:"Не указано"};
const noSubscription=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
const field="rounded-md border border-line bg-input px-2 py-1.5 text-sm";

export function PhoneWorkspace({initial,open,branches,owner,zone}:{initial:PhoneList;open?:string;branches:{id:string;name:string}[];owner:boolean;zone:string}){
  const hydrated=useSyncExternalStore(noSubscription,clientReady,serverReady);
  const [rows,setRows]=useState(initial),[detail,setDetail]=useState<PhoneDetails>(),[error,setError]=useState("");
  const [search,setSearch]=useState(""),[direction,setDirection]=useState(""),[disposition,setDisposition]=useState(""),[branch,setBranch]=useState("");
  const [note,setNote]=useState(""),[tags,setTags]=useState(""),[assignee,setAssignee]=useState(""),[feedback,setFeedback]=useState("");
  const [lines,setLines]=useState<PhonePolicyList>();
  const [loading,setLoading]=useState(false);
  const stamp=new Intl.DateTimeFormat("ru-RU",{timeZone:zone,dateStyle:"short",timeStyle:"short"});
  async function load(id:string){
    const reply=await phoneDetails(id);
    if(!reply.ok){setDetail(undefined);setError(reply.error);return;}
    setDetail(reply.data);setTags((reply.data.flags??[]).join(", "));setAssignee(String(reply.data.assigneeId??""));setError("");
  }
  useEffect(()=>{if(open)void load(open)},[open]);
  async function refresh(offset=0){
    setError("");
    const r=await phoneJournal({search,direction,disposition,branchId:branch,offset});
    if(r.ok)setRows(r.data);else setError(r.error);
  }
  async function mutate(fn:()=>Promise<{ok:boolean;error?:string}>,label:string){
    if(loading||!detail)return;
    setLoading(true);
    try{const r=await fn();if(!r.ok){setError(r.error??"Не удалось сохранить.");return;}
      setFeedback(label);await load(detail.id);await refresh();
    }finally{setLoading(false);}
  }
  function source(row:PhoneRow){return row.channelSource==="synthetic"?"Синтетический сценарий":row.channelSource==="gateway"?"Событие шлюза":"История (старый формат)";}
  return <div className="grid min-w-0 gap-3 p-3">
    <PageHeader title="Звонки">{owner&&<Button onClick={()=>void exportPhone().then(r=>{if(!r.ok){setError(r.error);return;}const u=URL.createObjectURL(new Blob([JSON.stringify(r.data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="phone-journal.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);})}>Экспорт истории</Button>}</PageHeader>
    <p className="text-xs text-fg-muted">Реальный SIP, WebRTC и запись с линии не подтверждены. История помечает происхождение данных. AI отключён от этого маршрута.</p>
    <form aria-label="Фильтр журнала" className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void refresh();}}>
      <label className="text-xs">Поиск по звонкам<Input aria-label="Поиск по звонкам" value={search} onChange={e=>setSearch(e.target.value)} maxLength={100}/></label>
      <label className="text-xs">Направление<select aria-label="Направление" className={field} value={direction} onChange={e=>setDirection(e.target.value)}><option value="">Все</option>{Object.entries(directionNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label className="text-xs">Исход<select aria-label="Исход" className={field} value={disposition} onChange={e=>setDisposition(e.target.value)}><option value="">Все</option>{Object.entries(names).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label className="text-xs">Филиал<select aria-label="Филиал" className={field} value={branch} onChange={e=>setBranch(e.target.value)}><option value="">Все</option>{branches.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>
      <Button type="submit" disabled={!hydrated}>Найти звонки</Button>
    </form>
    {error&&<p role="alert">{error}</p>}{feedback&&<p role="status">{feedback}</p>}
    <section className="overflow-x-auto" aria-label="История звонков">
      {!rows.results.length&&<p>Нет звонков по этим условиям.</p>}
      <ul className="grid gap-2">{rows.results.map(r=><li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line p-2">
        <Button variant="ghost" disabled={!hydrated} onClick={()=>void load(r.id)}>Открыть звонок {r.caller||"номер скрыт"}</Button>
        <Pill tone="neutral">{names[r.disposition]??r.disposition}</Pill><span>{directionNames[r.direction]??r.direction}</span>
        <span>{stamp.format(new Date(r.startedAt))} · {r.durationS} сек</span>
        {r.assigneeName&&<span>{r.assigneeName}</span>}<small>{source(r)}</small>
      </li>)}</ul>
      <div className="flex gap-2">{[["Назад",rows.previous],["Далее",rows.next]].map(([text,url])=>url&&<Button key={text} size="sm" onClick={()=>void refresh(Number(new URL(url).searchParams.get("offset")??0))}>{text}</Button>)}</div>
    </section>
    {detail&&<section aria-label="Карточка звонка" className="grid gap-3 rounded-md border border-line p-3">
      <h2 className="text-base font-medium">Звонок {detail.caller||"номер скрыт"}</h2>
      <p><strong>{names[detail.disposition]??detail.disposition}</strong> · {source(detail)} · {detail.endReason||"без указанной причины"} · {detail.durationS} сек</p>
      {detail.contactId&&<Link href={"/app/contacts?open="+detail.contactId}>Связанный контакт</Link>}
      <ul>{detail.leads.map(l=><li key={l.id}><Link href={"/app/leads?open="+l.id}>{l.title}</Link> · {l.status}</li>)}</ul>
      {detail.callbackState&&<p>{detail.callbackState==="open"?"Задача на обратный звонок создана":"Нет номера для обратного звонка"}</p>}
      <Button disabled={loading} onClick={()=>void mutate(()=>callbackPhone(detail.id),"Задача сохранена в CRM, внешнее соединение не запускалось.")}>Создать задачу на обратный звонок</Button>
      <h3>События звонка</h3><ul>{detail.events.map((e,i)=><li key={e.at+i}>{stamp.format(new Date(e.at))} · {e.kind} · {e.state}</li>)}</ul>
      <h3>Переводы</h3>{detail.transfers.length?<ul>{detail.transfers.map(t=><li key={t.id}>{t.operator} · {t.status}</li>)}</ul>:<p>Нет данных о переводах.</p>}
      <h3>Аудиозапись</h3>
      {!detail.recordings.length&&<p>Доступной записи нет.</p>}
      {detail.recordings.map(r=>{const u="/api/communications/phone/"+detail.id+"/"+r.id;return <div key={r.id}>{r.source==="synthetic"&&<small>Синтетический аудиофайл</small>}
        <audio controls preload="none" src={u} aria-label="Прослушать запись" className="max-w-full"/><a download href={u+"?download=1"}>Скачать запись</a></div>;})}
      <h3>Комментарии</h3><ul>{detail.notes.map(n=><li key={n.id}>{n.author} · {n.text}</li>)}</ul>
      <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void mutate(async()=>{const r=await notePhone(detail.id,note);if(r.ok)setNote("");return r;},"Комментарий сохранён.");}}>
        <label className="text-xs">Комментарий к звонку<Textarea aria-label="Комментарий к звонку" value={note} onChange={e=>setNote(e.target.value)} maxLength={1000}/></label>
        <Button type="submit" disabled={loading||note.trim().length<2}>Добавить комментарий</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {detail.canAssign&&<><label className="text-xs">Ответственный<select className={field} value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">Не назначен</option>{detail.assignees.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <Button disabled={loading} onClick={()=>void mutate(()=>updatePhone(detail.id,{assigneeId:assignee?Number(assignee):null}),"Ответственный сохранён.")}>Назначить</Button></>}
        <label className="text-xs">Метки<Input value={tags} onChange={e=>setTags(e.target.value)} maxLength={250}/></label>
        <Button disabled={loading} onClick={()=>void mutate(()=>updatePhone(detail.id,{tags:tags.split(",").map(x=>x.trim()).filter(Boolean)}),"Метки сохранены.")}>Сохранить метки</Button>
        <Button onClick={()=>void mutate(()=>updatePhone(detail.id,{rating:1}),"Оценка сохранена.")}>Хороший звонок</Button>
        <Button onClick={()=>void mutate(()=>updatePhone(detail.id,{rating:-1}),"Оценка сохранена.")}>Проблемный звонок</Button>
      </div>
      <p>Расшифровка пока не создаётся. {detail.summary||"Резюме отсутствует."} {detail.kbVersion?("База знаний v"+detail.kbVersion):"Без версии базы знаний"}{detail.promptVersion?(" · Конфигурация v"+detail.promptVersion):""}</p>
    </section>}
    {owner&&<details onToggle={e=>{if(e.currentTarget.open&&!lines)void phonePolicies().then(r=>r.ok?setLines(r.data):setError(r.error));}} className="rounded border border-line p-3">
      <summary>Правила маршрутизации линий</summary>
      <p>Сохранение правил не подключает провайдера. Допускается только согласованный технический шлюз.</p>
      {lines?.lines.map(l=><form key={l.id} className="my-2 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void savePhonePolicy(l.id,{pool:String(f.get("pool")),mode:String(f.get("mode")),operatorId:Number(f.get("operator"))||null,maxQueue:Number(f.get("queue")),assetRef:String(f.get("asset"))}).then(r=>r.ok?setFeedback("Правило сохранено; SIP не подтверждён."):setError(r.error));}}>
        <strong>{l.number} · {l.lines} линии</strong>
        <label>Пул<select name="pool" defaultValue={l.pool??"work"}><option value="work">Клиентский</option><option value="demo">Изолированный демо</option></select></label>
        <label>Обработка<select name="mode" defaultValue={l.mode??"callback"}><option value="callback">Обратный звонок</option><option value="operator">Оператор</option><option value="ivr">IVR</option><option value="message">Сообщение</option><option value="voicemail">Голосовая почта</option></select></label>
        <label>ID оператора<Input type="number" name="operator" defaultValue={l.operatorId??""}/></label>
        <label>Очередь<Input name="queue" type="number" min={0} max={40} defaultValue={l.maxQueue}/></label>
        <label>Код аудиосценария<Input name="asset" maxLength={80} defaultValue={l.assetRef}/></label>
        <Button type="submit">Сохранить маршрут</Button>
      </form>)}
    </details>}
  </div>;
}

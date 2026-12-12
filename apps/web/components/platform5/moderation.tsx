"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
interface RecordEntry {revision:number;stateLabel:string;event:string;actor:string;at:string;note:string;knowledgeVersion:number|null}
interface Material {contactEmail:string;knowledgeVersion:number|null;name?:string;sphere?:string;summary?:string;handoff?:string;serviceNames?:string[];stopTopics?:string[]}
interface Review {companyId:string;name:string;state:string;stateLabel:string;revision:number;checks:Record<string,string>;missing:string[];material:Material;history:RecordEntry[];notice:string;externalActivation:false}
interface Queue {companyId:string;name:string;state:string;label:string;revision:number}
const box="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4";
const field="w-full min-w-0 rounded-lg border border-line bg-bg px-3 py-2";
const btn="w-fit max-w-full rounded-lg border border-line px-3 py-2 text-left hover:underline disabled:opacity-50";
async function action<T>(route:string,data?:unknown):Promise<T>{
  const res=await fetch("/api/platform-management/moderation/"+route,{method:data===undefined?"GET":"POST",cache:"no-store",
    ...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})});
  const result=await res.json();if(!res.ok){const vals=Object.values(result).flat().filter(x=>typeof x==="string");throw new Error(typeof result.detail==="string"?result.detail:vals[0] as string||"Проверьте данные и полномочия.");}return result as T;
}
function History({view}:{view:Review}){
  return <section className={box} aria-label="История модерации"><h2 className="font-semibold">История модерации</h2><p>{view.notice}</p>
    {!view.history.length?<p>Решений и отправок ещё нет.</p>:<ol className="flex flex-col gap-3">{view.history.map(e=><li key={e.revision} className="border-b border-line pb-2 break-words"><strong>{e.stateLabel}</strong>{" · "}{e.actor}{" · "}<time dateTime={e.at}>{new Date(e.at).toLocaleString("ru-RU")}</time>{e.knowledgeVersion!=null&&<span> · База знаний v{e.knowledgeVersion}</span>}{e.note&&<p>{e.note}</p>}</li>)}</ol>}
  </section>;
}
export function CompanyModeration(){
  const [v,V]=useState<Review|null>(null),[note,N]=useState(""),[email,E]=useState(""),[err,F]=useState(""),[busy,B]=useState(false);
  async function run(act?:string){B(true);F("");try{const data=await action<Review>("owner/",act?{action:act,revision:v?.revision??0,...(act==="correct"?{note,contactEmail:email}:{})}:undefined);V(data);E(data.material.contactEmail);if(act==="correct")N("");}catch(ex){F((ex as Error).message);}finally{B(false);}}
  useEffect(()=>{let live=true;action<Review>("owner/").then(x=>{if(live){V(x);E(x.material.contactEmail);}}).catch(ex=>{if(live)F((ex as Error).message);});return()=>{live=false;};},[]);
  return <section aria-label="Модерация компании" className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4"><h1 className="text-2xl font-semibold">Модерация компании</h1><p>Ручная проверка опубликованных сведений. Решение не включает AI, телефонию или внешние каналы.</p>
    {err&&<p role="alert">{err}</p>}{v&&<><section className={box} aria-label="Заявка компании"><h2>{v.name}</h2><p>Состояние: <strong data-testid="moderation-state">{v.stateLabel}</strong></p><p>Опубликованная база знаний: {v.material.knowledgeVersion??"ещё нет"}</p>
    {v.missing.length>0&&<><h3>Требуется перед отправкой</h3><ul className="list-disc pl-6">{v.missing.map((x,i)=><li key={i}>{x}</li>)}</ul></>}
    <Link href="/onboarding/1" className="underline">Открыть анкету компании</Link>
    {v.state==="draft"&&<button className={btn} disabled={busy} onClick={()=>void run("prepare")}>Начать подготовку</button>}
    {v.state==="changes_requested"&&<><label>Рабочий email компании<input className={field} type="email" value={email} onChange={e=>E(e.target.value)}/></label>
    <label>Что исправлено<textarea className={field} value={note} onChange={e=>N(e.target.value)}/></label>
    <button className={btn} disabled={busy||note.trim().length<3} onClick={()=>void run("correct")}>Сохранить исправление</button></>}
    {(["draft","preparing","changes_requested"].includes(v.state)||(v.state==="queued"&&v.history[0]?.event==="historical"))&&<><p>При отправке вы разрешаете модератору просмотреть указанные рабочие сведения и опубликованную версию базы знаний, но не остальной кабинет.</p>
    <button className={btn} disabled={busy||!!v.missing.length||(v.state==="changes_requested"&&v.history[0]?.event!=="corrected")} onClick={()=>void run("submit")}>{v.state==="changes_requested"?"Отправить повторно":"Отправить на проверку"}</button></>}
    <button className={btn} disabled={busy} onClick={()=>void run()}>Обновить решение</button></section><History view={v}/></>}</section>;
}
export function InternalModeration(){
  const [reason,R]=useState(""),[items,Q]=useState<Queue[]|null>(null),[v,V]=useState<Review|null>(null),[note,N]=useState(""),[checks,C]=useState<Record<string,boolean>>({}),[decision,D]=useState("changes_requested"),[err,F]=useState(""),[busy,B]=useState(false);
  async function run(op:string,id?:string){B(true);F("");try{
    if(op==="queue"){const x=await action<{items:Queue[]}>("queue/",{reason});Q(x.items);V(null);}
    else if(op==="open"){V(await action<Review>(id+"/open/",{reason}));C({});N("");D("changes_requested");}
    else if(v){const x=await action<Review>(v.companyId+"/decision/",{reason,note,decision,checklist:checks,revision:v.revision});V(x);N("");C({});}
  }catch(ex){F((ex as Error).message);}finally{B(false);}}
  const available=v?.state==="queued"?[["changes_requested","Вернуть на исправление"],["approved","Одобрить"],["rejected","Отклонить"],["blocked","Заблокировать"]]:v?.state==="blocked"||v?.state==="rejected"?[["reopen","Открыть для исправлений"]]:v?.state==="approved"||v?.state==="changes_requested"?[["blocked","Заблокировать"]]:[];
  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4"><h1 className="text-2xl font-semibold">Проверка компаний</h1>
    <label>Основание внутреннего доступа<input className={field} maxLength={150} value={reason} onChange={e=>{R(e.target.value);V(null);Q(null);}}/></label><p>Укажите номер служебного задания или причину просмотра. Доступ к каждому делу фиксируется.</p>
    <button className={btn} disabled={busy||reason.trim().length<8} onClick={()=>void run("queue")}>Открыть очередь модерации</button>{err&&<p role="alert">{err}</p>}
    {items&&<section aria-label="Очередь модерации" className={box}><h2>Заявки на проверку</h2>{!items.length?<p>Заявок нет.</p>:items.map(x=><button key={x.companyId} className={btn} disabled={busy} onClick={()=>void run("open",x.companyId)}>{x.name||x.companyId} · {x.label}</button>)}</section>}
    {v&&<><section className={box} aria-label="Материалы проверки"><h2>{v.name}</h2><p>Состояние: <strong data-testid="moderation-state">{v.stateLabel}</strong></p><p>Рабочий контакт: {v.material.contactEmail||"не указан"}</p><p>База знаний v{v.material.knowledgeVersion??"не опубликована"}. {v.material.summary}</p><p>Услуги: {v.material.serviceNames?.join(", ")||"нет"}</p><p>Ограничения: {v.material.stopTopics?.join(", ")||"не указаны"}. Передача человеку: {v.material.handoff||"не указана"}.</p>
    {!!available.length&&<><fieldset><legend>Чек-лист модератора</legend>{Object.entries(v.checks).map(([key,label])=><label className="block" key={key}><input type="checkbox" checked={!!checks[key]} onChange={e=>C({...checks,[key]:e.target.checked})}/> {label}</label>)}</fieldset>
    <label>Решение<select className={field} value={available.some(a=>a[0]===decision)?decision:""} onChange={e=>D(e.target.value)}><option disabled value="">Выберите решение</option>{available.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></label>
    <label>Комментарий собственнику<textarea className={field} value={note} maxLength={1500} onChange={e=>N(e.target.value)}/></label>
    <button className={btn} disabled={busy||note.trim().length<3||!available.some(a=>a[0]===decision)} onClick={()=>void run("decide")}>Записать решение</button></>}</section><History view={v}/></>}</div>;
}

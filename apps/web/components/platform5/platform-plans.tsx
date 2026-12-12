"use client";

import Link from "next/link";
import { useCallback,useEffect,useState,useTransition,type FormEvent } from "react";
import { Button,Input,Select,Textarea } from "@all/ui";
import { FormField, grid, panel } from "@/components/organization/organization-fields";
import type { PlanMutation } from "./plans-client-contract";
import { CHANNELS,COUNTERS,FEATURES,INTEGRATIONS,MODES,PLAN_NAMES,STATUS,type Assignment,type Company,type Counter,type Limits,type Plan,type PlanCode } from "./plan-types";

const BASE="/api/platform-management/plans";
async function api<T>(tail="",method="GET",payload?:unknown):Promise<T>{
  const response=await fetch(BASE+tail,{method,cache:"no-store",headers:payload?{"Content-Type":"application/json"}:undefined,body:payload?JSON.stringify(payload):undefined});
  const data=await response.json();
  if(!response.ok) throw new Error(data.detail??"Не удалось выполнить действие.");
  return data as T;
}
const string=(f:FormData,k:string)=>String(f.get(k)??"").trim();
const list=(f:FormData,k:string)=>f.getAll(k).map(String);
const nullable=(f:FormData,k:string)=>string(f,k)===""?null:Number(string(f,k));
const date=(s:string|null)=>s?new Date(s).toLocaleString("ru"):"—";
const format=(s:string|null)=>s?new Date(Date.parse(s)-new Date(s).getTimezoneOffset()*60000).toISOString().slice(0,16):"";
const options=(row:Record<string,string>)=>Object.entries(row).map(([id,name])=><option key={id} value={id}>{name}</option>);
function Choice({name,label,items,selected}:{name:string;label:string;items:Record<string,string>;selected?:string[]}){
  return <fieldset className="space-y-2"><legend className="font-medium">{label}</legend><div className="flex flex-wrap gap-3 text-sm">
    {Object.entries(items).map(([key,text])=><label key={key} className="flex items-center gap-1"><input type="checkbox" name={name} value={key} defaultChecked={selected?.includes(key)}/> {text}</label>)}
  </div></fieldset>;
}
function Failure({error}:{error:string}) {return error?<p role="alert" className="mt-2 text-sm text-danger">{error}</p>:null;}
function MutationToast({notice}:{notice:string}) {return notice?<p role="status" className="mt-2 text-sm">{notice}</p>:null;}

export function PlatformPlans(){
  const [versions,setVersions]=useState<Plan[]>([]);
  const [companies,setCompanies]=useState<Company[]>([]);
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState("");
  const [assignment,setAssignment]=useState<Assignment|null>(null);
  const [code,setCode]=useState<PlanCode>("start");
  const [pending,start]=useTransition();
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const latest=versions.filter(v=>v.code===code).sort((a,b)=>b.version-a.version)[0];
  const load=useCallback(async()=>{
    try {
      const [v,c]=await Promise.all([api<Plan[]>(),api<Company[]>("/companies")]);
      setVersions(v);setCompanies(c);
    } catch(e) {setError((e as Error).message);}
  },[]);
  useEffect(()=>{void load();},[load]);
  const search=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    start(async()=>{try{setError("");setCompanies(await api<Company[]>("/companies?search="+encodeURIComponent(query)));}catch(err){setError((err as Error).message);}});
  };
  function pick(id:string){
    setSelected(id);setAssignment(null);setError("");setNotice("");
    if(!id) return;
    start(async()=>{try{setAssignment(await api<Assignment>("/assignments/"+id));}catch(e){setError((e as Error).message);}});
  }
  function updatePlan(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=new FormData(e.currentTarget);
    start(async()=>{
      setError("");setNotice("");
      try{
        const limits={...Object.fromEntries(Object.keys(COUNTERS).map(k=>[k,nullable(form,k)])),
          channels:list(form,"channels"),assistantModes:list(form,"assistantModes"),integrations:list(form,"integrations"),features:list(form,"features"),
          audioRetentionDays:nullable(form,"audioRetentionDays"),apiAccess:form.has("apiAccess")} as Limits;
        const payload:PlanMutation={code,expectedVersion:latest?.version??0,label:string(form,"label"),description:string(form,"description"),
          priceMinor:nullable(form,"priceMinor"),currency:string(form,"currency")||null,state:string(form,"state"),reason:string(form,"reason"),limits};
        const result=await api<Plan>("","POST",payload);setVersions(x=>[result,...x]);setNotice("Новая версия сохранена.");
      }catch(err){setError((err as Error).message);}
    });
  }
  function updateAssignment(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!assignment||!selected)return;
    const form=new FormData(e.currentTarget);const target=selected;
    start(async()=>{
      setError("");setNotice("");
      try{
        const payload:Record<string,unknown>={versionId:string(form,"versionId"),active:form.has("active"),expectedRevision:assignment.revision,reason:string(form,"reason")};
        for(const k of ["startsAt","endsAt"])if(string(form,k))payload[k]=new Date(string(form,k)).toISOString();
        setAssignment(await api<Assignment>("/assignments/"+target,"PUT",payload));setNotice("Назначение сохранено.");
      }catch(err){setError((err as Error).message);}
    });
  }
  return <section aria-label="Управление тарифами" className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
    <Link className="text-sm underline" href="/platform/access">Внутренняя панель</Link>
    <h1 className="font-display text-2xl">Управление тарифами</h1>
    <p className="text-sm text-fg-muted">Версии и доступ задаются вручную. Сохранение не включает оплату, AI или провайдеров.</p>
    <Failure error={error}/><MutationToast notice={notice}/>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={panel} aria-label="Каталог тарифов">
        <h2 className="mb-3 font-semibold">Каталог и версии</h2>
        <FormField label="Тариф каталога">{id=><Select id={id} value={code} onChange={e=>setCode(e.target.value as PlanCode)}>{options(PLAN_NAMES)}</Select>}</FormField>
        <p className="my-2 text-xs text-fg-muted">Пустой лимит — без ограничения. Ноль — ресурс недоступен. Сохраняется новая версия, а не правка старой.</p>
        <form onSubmit={updatePlan} key={`${code}:${latest?.version??0}`} className="space-y-3">
          <div className={grid}>
            <FormField label="Название тарифа">{id=><Input id={id} name="label" defaultValue={latest?.label??PLAN_NAMES[code]} maxLength={100} required/>}</FormField>
            <FormField label="Состояние публикации">{id=><Select id={id} name="state" defaultValue="draft">{options(STATUS)}</Select>}</FormField>
            <FormField label="Подтверждённая цена (младшие единицы)">{id=><Input id={id} name="priceMinor" type="number" min={0} max={1000000000} defaultValue={latest?.priceMinor??""}/>}</FormField>
            <FormField label="Валюта цены">{id=><Select id={id} name="currency" defaultValue={latest?.currency??""}>{options({"":"Не утверждена",KGS:"KGS",KZT:"KZT",RUB:"RUB",USD:"USD"})}</Select>}</FormField>
          </div>
          <FormField label="Описание">{id=><Textarea id={id} name="description" defaultValue={latest?.description} rows={2} maxLength={500}/>}</FormField>
          <div className={grid}>{Object.entries(COUNTERS).map(([k,label])=><FormField label={label} key={k}>{id=>
            <Input id={id} name={k} type="number" min={0} max={100000000} defaultValue={latest?.limits[k as Counter]??""}/>}</FormField>)}
            <FormField label="Срок доступа к аудио (дней)">{id=><Input id={id} name="audioRetentionDays" type="number" min={0} max={3650} defaultValue={latest?.limits.audioRetentionDays??""}/>}</FormField>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="apiAccess" defaultChecked={latest?.limits.apiAccess}/>Интеграционный API</label>
          </div>
          <Choice label="Каналы" name="channels" items={CHANNELS} selected={latest?.limits.channels}/>
          <Choice label="Режимы будущего ассистента" name="assistantModes" items={MODES} selected={latest?.limits.assistantModes}/>
          <Choice label="Интеграции" name="integrations" items={INTEGRATIONS} selected={latest?.limits.integrations}/>
          <Choice label="Доступные функции" name="features" items={FEATURES} selected={latest?.limits.features}/>
          <FormField label="Основание новой версии">{id=><Input id={id} name="reason" minLength={8} maxLength={150} required/>}</FormField>
          <Button variant="primary" type="submit" loading={pending}>Сохранить новую версию</Button>
        </form>
        <details className="mt-4"><summary>Версии выбранного тарифа</summary>
          <ul className="divide-y divide-line text-sm">{versions.filter(v=>v.code===code).map(v=><li className="py-2" key={v.id}>Версия {v.version} · {STATUS[v.state]} · {date(v.createdAt)}{v.priceMinor===null?" · Цена не утверждена":""}</li>)}</ul>
        </details>
      </section>
      <section className={panel} aria-label="Назначение тарифа">
        <h2 className="mb-3 font-semibold">Назначение компании</h2>
        <form className="mb-3 flex items-end gap-2" onSubmit={search}>
          <div className="flex-1"><FormField label="Поиск компании">{id=><Input id={id} value={query} onChange={e=>setQuery(e.target.value)} maxLength={100}/>}</FormField></div>
          <Button type="submit" loading={pending}>Найти</Button>
        </form>
        <FormField label="Компания">{id=><Select id={id} value={selected} onChange={e=>pick(e.target.value)} disabled={pending}>
          <option value="">Выберите компанию</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</FormField>
        {assignment&&<>
          <p className="my-3 text-sm">{!assignment.assigned?"Тариф не назначен.":assignment.active?"Доступ активен.":"Доступ не активен."}</p>
          <form onSubmit={updateAssignment} key={`${selected}:${assignment.revision}`} className="space-y-3">
            <FormField label="Версия для назначения">{id=><Select id={id} name="versionId" defaultValue={assignment.plan?.id??""} required>
              <option value="">Выберите сохранённую версию</option>{versions.filter(x=>x.state!=="withdrawn").map(v=>
                <option value={v.id} key={v.id}>{v.label} · v{v.version}</option>)}</Select>}</FormField>
            <label className="flex gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={assignment.configuredActive??false}/>Активировать доступ</label>
            <div className={grid}>
              <FormField label="Начало периода">{id=><Input id={id} name="startsAt" type="datetime-local" defaultValue={format(assignment.startsAt)}/>}</FormField>
              <FormField label="Конец периода">{id=><Input id={id} name="endsAt" type="datetime-local" defaultValue={format(assignment.endsAt)}/>}</FormField>
            </div>
            <p className="text-xs text-fg-muted">Без дат первое назначение действует 30 суток. Оплата для активации не требуется.</p>
            <FormField label="Основание назначения">{id=><Input id={id} name="reason" minLength={8} maxLength={150} required/>}</FormField>
            <Button variant="primary" type="submit" loading={pending}>Сохранить назначение</Button>
          </form>
          {assignment.assigned&&<ul className="mt-4 divide-y divide-line text-sm" aria-label="История назначения">
            {assignment.history.map(h=><li className="py-2" key={h.revision}>Запись {h.revision} · {PLAN_NAMES[h.code]} v{h.version} · {h.active?"Активирован":"Отключён"} · {date(h.createdAt)}<p className="text-fg-muted">{h.reason}</p></li>)}
          </ul>}
        </>}
      </section>
    </div>
  </section>;
}

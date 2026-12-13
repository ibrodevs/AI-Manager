"use client";

import {useEffect,useState,useSyncExternalStore} from "react";
import Link from "next/link";
import {useTranslations} from "next-intl";
import {samePhoneFilters} from "./phone-types";
import {Button,Input,PageHeader,Pill,Textarea} from "@all/ui";
import {callbackPhone,exportPhone,notePhone,phoneDetails,phoneJournal,phonePolicies,savePhonePolicy,updatePhone} from "@/lib/phone-actions";
import type {PhoneDetails,PhoneFilters,PhoneList,PhonePolicyList,PhoneRow} from "./phone-types";

type ExportPart = { part: number; count: number; nextCursor: string | null };
const noSubscription=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
const field="rounded-md border border-line bg-input px-2 py-1.5 text-sm";

export function PhoneWorkspace({initial,open,branches,owner,zone,companyId}:{companyId:string;initial:PhoneList;open?:string;branches:{id:string;name:string}[];owner:boolean;zone:string}){
  const calls=useTranslations("calls");
  const t=useTranslations("calls.journal");
  const directionNames:Record<string,string>={inbound:t("inbound"),outbound:t("outbound"),unknown:t("unknown")};
  const names:Record<string,string>={missed:t("missed"),failed:t("failed"),transferred:t("transferred"),completed:t("completed"),ongoing:t("ongoing"),unknown:t("unknown")};
  const [lastPart,setLastPart]=useState<ExportPart>();
  const [exporting,setExporting]=useState(false);
  const hydrated=useSyncExternalStore(noSubscription,clientReady,serverReady);
  const [rows,setRows]=useState(initial),[detail,setDetail]=useState<PhoneDetails>(),[error,setError]=useState("");
  const [search,setSearch]=useState(""),[direction,setDirection]=useState(""),[disposition,setDisposition]=useState(""),[branch,setBranch]=useState("");
  // Draft controls do not change the current selection until the journal accepts them.
  const [applied,setApplied]=useState<PhoneFilters>({}),[offset,setOffset]=useState(0);
  const [note,setNote]=useState(""),[tags,setTags]=useState(""),[assignee,setAssignee]=useState(""),[feedback,setFeedback]=useState("");
  const [lines,setLines]=useState<PhonePolicyList>();
  const [loading,setLoading]=useState(false);
  const draft={search:search.trim(),direction,disposition,branchId:branch};
  const draftChanged=!samePhoneFilters(draft,applied);
  const stamp=new Intl.DateTimeFormat("ru-RU",{timeZone:zone,dateStyle:"short",timeStyle:"short"});
  async function load(id:string){
    const reply=await phoneDetails(id);
    if(!reply.ok){setDetail(undefined);setError(reply.error);return;}
    setDetail(reply.data);setTags((reply.data.flags??[]).join(", "));setAssignee(String(reply.data.assigneeId??""));setError("");
  }
  useEffect(()=>{if(open)void load(open)},[open]);
  async function perform(action:()=>Promise<void>){
    if(loading)return;
    setLoading(true);setError("");setFeedback("");
    try{await action();}
    catch{setError("Не удалось выполнить действие со звонком.");}
    finally{setLoading(false);}
  }
  async function refresh(nextOffset:number,filters=applied){
    const r=await phoneJournal({...filters,offset:nextOffset});
    if(!r.ok){setError(r.error);return;}
    if(!samePhoneFilters(filters,applied))setLastPart(undefined);
    setRows(r.data);setApplied(filters);setOffset(nextOffset);
    if(detail&&!r.data.results.some(row=>row.id===detail.id))setDetail(undefined);
  }
  async function download(previous?: ExportPart){
    if(!owner || (previous && !previous.nextCursor))return;
    setExporting(true);
    try{
      const r=await exportPhone(companyId,applied,previous?.nextCursor ?? undefined);
      if(!r.ok){
        if(r.reason!=="unavailable")setLastPart(undefined);
        setError(t(r.reason));
        return;
      }
      const part=(previous?.part ?? 0)+1;
      const count=r.file.records.length;
      // Preserve the original empty first file, but a live tail can disappear between clicks.
      if(!previous || count){
        const url=URL.createObjectURL(new Blob([JSON.stringify(r.file,null,2)],{type:"application/json"}));
        const link=document.createElement("a");
        link.href=url;
        link.download=part===1?"phone-journal.json":`phone-journal-part-${part}.json`;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
      setLastPart({part,count,nextCursor:r.nextCursor});
    }catch{setError(t("unavailable"));}
    finally{setExporting(false);}
  }
  async function review(patch:{tags:string[]}|{rating:1|-1|null}){
    if(!detail)return;
    if("tags" in patch&&(patch.tags.length>15||patch.tags.some(tag=>Array.from(tag).length>40))){
      setError("Можно добавить до 15 меток по 40 символов.");return;
    }
    const r=await updatePhone(detail.id,patch);
    if(!r.ok){setError(r.error);return;}
    setDetail(r.data);
    if("tags" in patch){
      setTags((r.data.flags??[]).join(", "));setFeedback("Метки сохранены.");
    }else setFeedback(r.data.rating==null?"Оценка снята.":"Оценка сохранена.");
  }
  async function mutate(fn:()=>Promise<{ok:boolean;error?:string}>,label:string){
    if(!detail)return;
    await perform(async()=>{
      const r=await fn();
      if(!r.ok){setError(r.error??"Не удалось сохранить.");return;}
      setFeedback(label);await load(detail.id);await refresh(offset);
    });
  }
  function source(row:PhoneRow){return row.channelSource==="synthetic"?"Синтетический сценарий":row.channelSource==="gateway"?"Событие шлюза":"История (старый формат)";}
  return <div className="grid min-w-0 gap-3 p-3">
    <PageHeader title={calls("title")}>{owner&&<Button disabled={!hydrated||loading} onClick={()=>void perform(()=>download())}>{t("begin")}</Button>}</PageHeader>
    {owner&&<section className="grid min-w-0 gap-2 text-xs" aria-label={t("heading")}>
      <p className="text-fg-muted">{t("limit")}{draftChanged&&" "+t("apply")}</p>
      {exporting?<p role="status">{t("preparing")}</p>:lastPart&&<>
        <p role="status">{lastPart.count
          ? t("part",{part:lastPart.part,count:lastPart.count})+" "+t(lastPart.nextCursor?"more":"last")
          : t(lastPart.part===1?"empty":"noMore")}</p>
        {lastPart.nextCursor&&<Button className="justify-self-start" disabled={loading} onClick={()=>void perform(()=>download(lastPart))}>{t("next")}</Button>}
      </>}
    </section>}
    <p className="text-xs text-fg-muted">{t("notice")}</p>
    <form aria-label={t("filter")} className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void perform(()=>refresh(0,draft));}}>
      <label className="text-xs">{t("search")}<Input aria-label={t("search")} value={search} onChange={e=>setSearch(e.target.value)} maxLength={100}/></label>
      <label className="text-xs">{t("direction")}<select aria-label={t("direction")} className={field} value={direction} onChange={e=>setDirection(e.target.value)}><option value="">{t("all")}</option>{Object.entries(directionNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label className="text-xs">{t("outcome")}<select aria-label={t("outcome")} className={field} value={disposition} onChange={e=>setDisposition(e.target.value)}><option value="">{t("all")}</option>{Object.entries(names).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label className="text-xs">{t("branch")}<select aria-label={t("branch")} className={field} value={branch} onChange={e=>setBranch(e.target.value)}><option value="">{t("all")}</option>{branches.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>
      <Button type="submit" disabled={!hydrated||loading}>{t("find")}</Button>
    </form>
    {error&&<p role="alert">{error}</p>}{feedback&&<p role="status">{feedback}</p>}
    <section className="overflow-x-auto" aria-label={t("journal")}>
      <p className="text-xs text-fg-muted">{t("found",{count:rows.count})}</p>
      {!rows.results.length&&<p>{t("none")}</p>}
      <ul className="grid gap-2">{rows.results.map(r=><li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line p-2">
        <Button variant="ghost" disabled={!hydrated||loading} onClick={()=>void perform(()=>load(r.id))}>Открыть звонок {r.caller||"номер скрыт"}</Button>
        <Pill tone="neutral">{names[r.disposition]??r.disposition}</Pill><span>{directionNames[r.direction]??r.direction}</span>
        <span>{stamp.format(new Date(r.startedAt))} · {r.durationS} сек</span>
        {r.assigneeName&&<span>{r.assigneeName}</span>}<small>{source(r)}</small>
      </li>)}</ul>
      <div className="flex gap-2">{[[t("previous"),rows.previous],[t("forward"),rows.next]].map(([text,url])=>url&&<Button key={text} size="sm" disabled={loading} onClick={()=>void perform(()=>refresh(Number(new URL(url).searchParams.get("offset")??0)))}>{text}</Button>)}</div>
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
        <label className="text-xs">Метки<Input disabled={loading} value={tags} onChange={e=>setTags(e.target.value)} maxLength={1256} placeholder="Через запятую"/></label>
        <Button disabled={loading} onClick={()=>void perform(()=>review({tags:tags.split(",").map(x=>x.trim()).filter(Boolean)}))}>Сохранить метки</Button>
      </div>
      <p aria-live="polite">Оценка качества: {detail.rating===1?"Хороший звонок":detail.rating===-1?"Проблемный звонок":"Без оценки"}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Оценка качества">
        <Button disabled={loading} variant={detail.rating===1?"primary":"secondary"} aria-pressed={detail.rating===1} onClick={()=>void perform(()=>review({rating:1}))}>Хороший звонок</Button>
        <Button disabled={loading} variant={detail.rating===-1?"primary":"secondary"} aria-pressed={detail.rating===-1} onClick={()=>void perform(()=>review({rating:-1}))}>Проблемный звонок</Button>
        <Button disabled={loading||detail.rating==null} onClick={()=>void perform(()=>review({rating:null}))}>Снять оценку</Button>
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

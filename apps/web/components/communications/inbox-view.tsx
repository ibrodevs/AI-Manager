"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Input } from "@all/ui";
import { inboxAction, inboxLead, inboxMarkRead, inboxReply } from "@/lib/communications-inbox-actions";
import { inboxChannels, inboxDelivery, inboxStates, type InboxAction, type InboxDetail,
  type InboxMember, type InboxMessage, type InboxPage, type InboxThread } from "@/lib/communications-inbox-types";

const box="space-y-3 min-w-0 rounded-xl border border-line p-4";
const control="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm";
const labels=(map:Record<string,string>,value:string)=>map[value]||value;
const reasons:Record<string,string>={
  take:"Перехватил оператор", assign:"Назначен оператор",transfer:"Передан сотруднику",
  release:"Возврат в очередь, автоматические ответы выключены",close:"Закрыт",reopen:"Открыт снова",
  idle_reminder:"Напоминание об отсутствии активности",lead_created:"Создана заявка",incoming_reopen:"Диалог открыт входящим сообщением",
};
const api="/api/comms/inbox";
type Filters={scope:string;channel:string;status:string;search:string;assigneeId:string;unread:string;offset:number};
const defaultFilters:Filters={scope:"active",channel:"",status:"",search:"",assigneeId:"",unread:"",offset:0};

function personName(x:InboxThread){return x.contact?.name||x.contact?.phone||labels(inboxChannels,x.channel);}
function stamp(s:string){return new Date(s).toLocaleString("ru-RU");}
async function get<T>(suffix:string, signal?:AbortSignal):Promise<T>{
  const r=await fetch(api+suffix,{cache:"no-store",signal});
  if(!r.ok)throw Object.assign(new Error("Не удалось обновить Inbox."),{status:r.status});
  return await r.json() as T;
}
function field(label:string,el:React.ReactNode){return <label className="flex flex-col gap-1 text-sm font-medium"><span>{label}</span>{el}</label>;}
function combine(old:InboxMessage[],fresh:InboxMessage[]){
  if(!old.length)return fresh;
  const found=new Map(old.map(m=>[m.id,m]));
  for(const item of fresh)found.set(item.id,item);
  return [...found.values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
}
function MessageList({id,messages}:{id:string;messages:InboxMessage[]}){
  return <ul aria-label="История переписки" className="space-y-3">
    {messages.map(m=><li key={m.id} className={`max-w-full rounded-lg border border-line p-3 text-sm ${m.direction==="out"?"ml-auto w-fit bg-bg-subtle":"mr-auto w-fit"}`}>
      <div className="flex flex-wrap gap-2 text-xs text-fg-muted">
        <span>{m.direction==="in"?"Клиент":m.author==="operator"?"Оператор":"История автоматического ответа"}</span>
        <time dateTime={m.createdAt}>{stamp(m.createdAt)}</time>
        {m.direction==="out"&&<span aria-label="Статус доставки">{inboxDelivery[m.status]||"Доставка не подтверждена"}</span>}
      </div>
      <p className="whitespace-pre-wrap break-words">{m.body}</p>
      {m.attachments.map(f=><a className="block underline" download key={f.id} href={`${api}/${id}/files/${f.id}`}>{f.name}</a>)}
    </li>)}
  </ul>;
}

function Actions({thread,people,me,role,changed}:{thread:InboxDetail;people:InboxMember[];me:string;role:string;changed:()=>void}){
  const [busy,start]=useTransition();
  const [err,setErr]=useState("");
  const [notice,setNotice]=useState("");
  const [target,setTarget]=useState("");
  const [lead,setLead]=useState<string|null>(null);
  const owners=role==="owner"||role==="admin";
  function action(verb:InboxAction,id?:string){
    setErr("");setNotice("");
    start(async()=>{
      const r=await inboxAction(thread.id,verb,id);
      if(!r.ok){setErr(r.error);return;}
      setNotice("Диалог обновлён.");changed();
    });
  }
  return <section className={box} aria-label="Действия над диалогом">
    <div className="flex flex-wrap gap-2">
      {thread.state==="closed"?<Button type="button" loading={busy} onClick={()=>action("reopen")}>Открыть заново</Button>:<>
        {(thread.state!=="operator"||thread.assigneeId!==me)&&<Button type="button" variant="primary" loading={busy} onClick={()=>action("take")}>Перехватить диалог</Button>}
        {thread.state==="operator"&&(owners||thread.assigneeId===me)&&<Button type="button" loading={busy} onClick={()=>action("release")}>Вернуть в очередь</Button>}
        <Button type="button" loading={busy} onClick={()=>action("close")}>Закрыть диалог</Button>
      </>}
    </div>
    {thread.state!=="closed"&&(owners||thread.assigneeId===me)&&
      <div className="flex flex-wrap items-end gap-2">
        {field("Новый ответственный",<select value={target} onChange={e=>setTarget(e.target.value)} className={control}>
          <option value="">Выберите сотрудника</option>{people.filter(p=>p.id!==thread.assigneeId).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>)}
        <Button type="button" disabled={!target} loading={busy} onClick={()=>action(thread.assigneeId?"transfer":"assign",target)}>{thread.assigneeId?"Передать диалог":"Назначить ответственного"}</Button>
      </div>}
    {(lead||thread.leadId)?<Link href={`/app/leads?open=${lead||thread.leadId}`} className="underline">Открыть заявку</Link>:
      <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
        e.preventDefault();setErr("");const f=new FormData(e.currentTarget);
        start(async()=>{
          const r=await inboxLead(thread.id,String(f.get("title")||"").trim());
          if(!r.ok){setErr(r.error);return;}setLead(r.data.id);setNotice("Заявка сохранена.");changed();
        });
      }}>
        {field("Название заявки",<Input name="title" maxLength={200} required defaultValue="Обращение из переписки"/>)}
        <Button type="submit" loading={busy}>Создать заявку</Button>
      </form>}
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {err&&<p role="alert" className="text-sm text-danger">{err}</p>}
  </section>;
}

function Reply({thread,me,changed}:{thread:InboxDetail;me:string;changed:(item?:InboxMessage)=>void}){
  const [busy,start]=useTransition();
  const [err,setErr]=useState("");
  const [notice,setNotice]=useState("");
  const token=useRef("");
  if(thread.optedOut)return <p className="text-sm text-fg-muted">Клиент отказался от исходящих сообщений.</p>;
  if(thread.state==="closed")return <p className="text-sm text-fg-muted">Чтобы ответить, сначала откройте диалог.</p>;
  if(thread.assigneeId&&thread.assigneeId!==me)return <p className="text-sm text-fg-muted">Перед ответом назначьте диалог себе.</p>;
  return <form className={box} onSubmit={e=>{
    e.preventDefault();const form=e.currentTarget;const input=new FormData(form);
    const body=String(input.get("body")||"").trim();const files=input.getAll("attachments").filter((f):f is File=>f instanceof File&&f.size>0);
    if(!body&&!files.length){setErr("Введите сообщение или добавьте файл.");return;}
    if(files.length>4||files.some(f=>f.size>1024*1024)||files.reduce((sum,f)=>sum+f.size,0)>1.75*1024*1024){
      setErr("До 4 вложений по 1 МБ, общий размер не более 1,75 МБ.");return;
    }
    if(!token.current)token.current=crypto.randomUUID();
    const data=new FormData();data.set("idempotencyKey",token.current);data.set("body",body);
    files.forEach(f=>data.append("attachments",f));
    setErr("");setNotice("");
    start(async()=>{
      const r=await inboxReply(thread.id,data);
      if(!r.ok){setErr(r.error);return;}
      token.current="";form.reset();setNotice(inboxDelivery[r.data.status]||"Сообщение сохранено.");changed(r.data);
    });
  }} onChange={()=>{token.current="";}}>
    {field("Ручной ответ",<textarea className={control} name="body" rows={3} maxLength={4000} readOnly={busy}/>)}
    {field("Вложения ответа",<Input name="attachments" type="file" accept="image/png,image/jpeg,text/plain,.txt" multiple disabled={busy}/>)}
    <p className="text-xs text-fg-muted">Статус «Доставлено» появляется только после подтверждения канала или виджета.</p>
    <Button type="submit" variant="primary" loading={busy}>Ответить клиенту</Button>
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {err&&<p role="alert" className="text-sm text-danger">{err}</p>}
  </form>;
}

export function CommunicationsInbox({initial,initialDetail,people,me,role}:{
  initial:InboxPage;initialDetail:InboxDetail|null;people:InboxMember[];me:string;role:string;
}){
  const [filter,setFilter]=useState<Filters>(defaultFilters);
  const [list,setList]=useState(initial);
  const [open,setOpen]=useState<string|null>(initialDetail?.id||null);
  const [detail,setDetail]=useState<InboxDetail|null>(initialDetail);
  const [older,setOlder]=useState<InboxMessage[]>([]);
  const [cursor,setCursor]=useState<string|null|undefined>();
  const [failure,setFailure]=useState("");
  const [revision,refresh]=useState(0);
  const [busy,start]=useTransition();
  const read=useRef("");
  const ctl=useRef<AbortController|null>(null);
  const prevOpen=useRef<string|null>(open);

  function select(id:string){
    if(id===open)return;
    ctl.current?.abort();prevOpen.current=id;
    setOpen(id);setDetail(null);setOlder([]);setCursor(undefined);setFailure("");
    const url=new URL(window.location.href);url.searchParams.set("open",id);window.history.replaceState(null,"",url);
  }

  useEffect(()=>{
    const controller=new AbortController();
    ctl.current=controller;
    let running=false;
    async function load(){
      if(running||controller.signal.aborted||document.visibilityState==="hidden")return;
      running=true;
      try{
        const query=new URLSearchParams({limit:"25",offset:String(filter.offset),scope:filter.scope});
        for(const k of ["channel","status","search","assigneeId","unread"] as const){if(filter[k])query.set(k,filter[k]);}
        const collection=get<InboxPage>(`?${query}`,controller.signal);
        const active=open?get<InboxDetail>(`/${open}`,controller.signal).catch(e=>{
          if(e.status===403||e.status===404)return null;
          throw e;
        }):Promise.resolve(null);
        const [page,thread]=await Promise.all([collection,active]);
        if(controller.signal.aborted)return;
        setList(page);setFailure(open&&!thread?"Диалог недоступен.":"");
        setDetail(thread);
        if(open&&!thread){setOlder([]);setCursor(undefined);}
        const last=thread?.messages.at(-1);
        if(thread&&last&&thread.unread>0&&read.current!==thread.id+":"+last.id){
          read.current=thread.id+":"+last.id;
          void inboxMarkRead(thread.id,last.id).then(r=>{if(!r.ok)read.current="";});
        }
      }catch(e){
        if(!controller.signal.aborted){
          if((e as {status?:number}).status===401||(e as {status?:number}).status===403){setDetail(null);setOlder([]);setList({count:0,next:null,previous:null,results:[],unread:0});}
          setFailure("Не удалось обновить Inbox. Повторяем автоматически.");
        }
      }finally{running=false;}
    }
    void load();
    const timer=window.setInterval(()=>void load(),2500);
    const foreground=()=>void load();
    document.addEventListener("visibilitychange",foreground);
    return()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",foreground);};
  },[filter,open,revision]);

  const active=detail?.id===open?detail:null;
  const back=cursor===undefined?active?.before:cursor;
  const messages=active?combine(older,active.messages):[];
  function loadOlder(){
    if(!back||!open)return;
    start(async()=>{
      try{
        const incoming=await get<InboxDetail>(`/${open}?before=${back}`);
        if(prevOpen.current!==open)return;
        setOlder(old=>combine(old,incoming.messages));setCursor(incoming.before);
      }catch{setFailure("Не удалось загрузить историю.");}
    });
  }

  return <div className="space-y-4">
    <header className="flex flex-wrap items-center gap-4"><h1 className="font-display text-2xl">Чаты</h1>
      <span aria-label="Всего непрочитанных">Непрочитанные: {list.unread}</span></header>
    <form className="grid items-end gap-2 md:grid-cols-4 xl:grid-cols-7" onSubmit={e=>{
      e.preventDefault();const data=new FormData(e.currentTarget);
      setFilter({scope:String(data.get("scope")),channel:String(data.get("channel")),status:String(data.get("status")),
        search:String(data.get("search")).trim(),assigneeId:String(data.get("assigneeId")),unread:data.has("unread")?"1":"",offset:0});
    }}>
      {field("Поиск диалогов",<Input name="search" maxLength={100}/>)}
      {field("Раздел",<select name="scope" className={control} defaultValue="active"><option value="active">Активные</option><option value="archive">Архив</option><option value="all">Все</option></select>)}
      {field("Канал",<select name="channel" className={control}><option value="">Все</option>{Object.entries(inboxChannels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>)}
      {field("Статус диалога",<select name="status" className={control}><option value="">Все</option>{Object.entries(inboxStates).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>)}
      {field("Ответственный",<select name="assigneeId" className={control}><option value="">Все</option><option value="unassigned">Без ответственного</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>)}
      <label className="flex items-center gap-2 text-sm"><input name="unread" type="checkbox"/> Только непрочитанные</label><Button type="submit">Найти диалоги</Button>
    </form>
    {failure&&<p className="text-sm text-danger" role="alert">{failure}</p>}
    <div className="grid gap-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
      <section className={box} aria-label="Список диалогов">
        {list.results.length===0?<p className="text-sm text-fg-muted">Подходящих диалогов нет.</p>:<ul className="space-y-2">
          {list.results.map(t=><li key={t.id}><button type="button" aria-current={open===t.id?"true":undefined}
            onClick={()=>select(t.id)} className="w-full space-y-1 rounded-md border border-line p-2 text-left hover:bg-bg-subtle">
            <span className="block font-medium">{personName(t)}</span>
            <span className="block text-xs text-fg-muted">{labels(inboxChannels,t.channel)} · {labels(inboxStates,t.state)}{t.unread>0&&` · непрочитано ${t.unread}`}</span>
            <span className="block break-words text-sm">{t.lastMessage}</span>
          </button></li>)}
        </ul>}
        <nav className="flex gap-3" aria-label="Страницы диалогов">
          {list.previous&&<Button type="button" onClick={()=>setFilter(f=>({...f,offset:Math.max(0,f.offset-25)}))}>Назад</Button>}
          {list.next&&<Button type="button" onClick={()=>setFilter(f=>({...f,offset:f.offset+25}))}>Далее</Button>}
        </nav>
      </section>
      {active?<section className={box} aria-label="Открытый диалог" key={active.id}>
        <h2 className="font-display text-xl">{personName(active)}</h2>
        <p className="text-sm">{labels(inboxChannels,active.channel)} · <span aria-label="Текущий статус">{labels(inboxStates,active.state)}</span></p>
        {active.contact&&<div className={box}>
          <strong>Карточка клиента</strong><p>{active.contact.name} {active.contact.phone}</p>
          <Link className="underline" href={`/app/contacts?open=${active.contact.id}`}>Открыть контакт</Link>
        </div>}
        {back&&<Button type="button" loading={busy} onClick={loadOlder}>Загрузить более ранние сообщения</Button>}
        <MessageList id={active.id} messages={messages}/>
        <Reply thread={active} me={me} changed={item=>{
          if(item)setDetail(current=>current&&current.id===active.id?{...current,messages:combine(current.messages,[item])}:current);
          refresh(x=>x+1);
        }}/>
        <Actions thread={active} people={people} me={me} role={role} changed={()=>refresh(x=>x+1)}/>
        <details className={box}><summary>История перехватов и назначений</summary><ul>
          {active.history.map(h=><li className="text-sm" key={h.id}><time>{stamp(h.at)}</time> · {reasons[h.kind]||h.kind}
            {h.nextAssigneeId&&` · ${people.find(p=>p.id===h.nextAssigneeId)?.name||"Сотрудник"}`}</li>)}
        </ul></details>
      </section>:<p className="self-start rounded-xl border border-line p-4 text-sm text-fg-muted">Откройте диалог из списка.</p>}
    </div>
  </div>;
}

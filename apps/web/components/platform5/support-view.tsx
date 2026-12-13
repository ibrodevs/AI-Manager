"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Input } from "@all/ui";
import { supportAction,supportDetail,supportList,supportOpen,supportReply } from "@/lib/support-actions";
import { supportCategories,supportEvents,supportPriorities,supportStates,
  type Specialist,type SupportArticle,type SupportCase,type SupportDetail,type SupportFile,type SupportFilters,
  type SupportHealth,type SupportMessage,type SupportPage,type SupportSide } from "@/lib/support-types";

const card="min-w-0 space-y-3 rounded-lg border border-line p-4";
const control="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm";
const selectItems=(choices:Record<string,string>)=>Object.entries(choices).map(([k,v])=><option key={k} value={k}>{v}</option>);
const label=(map:Record<string,string>,key:string)=>map[key]||key;
const stamp=(at:string)=>new Date(at).toLocaleString("ru-RU");
function Field({label,children}:{label:string;children:React.ReactNode}){
  return <label className="flex min-w-0 flex-col gap-1 text-sm font-medium"><span>{label}</span>{children}</label>;
}
function validateFiles(values:FormDataEntryValue[]){
  const files=values.filter((x):x is File=>x instanceof File&&x.size>0);
  if(files.length>3||files.some(x=>x.size>1024*1024)||files.reduce((sum,f)=>sum+f.size,0)>1.5*1024*1024){
    throw new Error("До трёх файлов по 1 МБ, суммарно не более 1,5 МБ.");
  }
  return files;
}
type Notice={error?:string;status?:string};
function Feedback({notice}:{notice:Notice}){
  return <>{notice.error&&<p className="text-sm text-danger" role="alert">{notice.error}</p>}
    {notice.status&&<p className="text-sm" role="status">{notice.status}</p>}</>;
}

function OpenForm({onOpened}:{onOpened:(row:SupportCase)=>void}){
  const [notice,setNotice]=useState<Notice>({});
  const [busy,start]=useTransition();
  const attempt=useRef("");
  return <form aria-label="Новое обращение" className={card} onChange={()=>{attempt.current="";}} onSubmit={e=>{
    e.preventDefault();setNotice({});
    const f=new FormData(e.currentTarget);let files:File[];
    try{files=validateFiles(f.getAll("files"));}catch(err){setNotice({error:(err as Error).message});return;}
    const payload=new FormData();
    if(!attempt.current)attempt.current=crypto.randomUUID();
    payload.set("requestId",attempt.current);
    for(const k of ["subject","category","priority","body"])payload.set(k,String(f.get(k)||""));
    payload.set("consentToTicketSharing",f.has("consent")?"true":"false");
    files.forEach(x=>payload.append("files",x));
    start(async()=>{
      const result=await supportOpen(payload);
      if(!result.ok){setNotice({error:result.error});return;}
      attempt.current="";onOpened(result.data);
    });
  }}>
    <h2 className="font-display text-lg">Новое обращение</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Тема обращения"><Input name="subject" required maxLength={160}/></Field>
      <Field label="Категория"><select name="category" className={control} defaultValue="technical">{selectItems(supportCategories)}</select></Field>
      <Field label="Приоритет"><select name="priority" className={control} defaultValue="normal">{selectItems(supportPriorities)}</select></Field>
    </div>
    <Field label="Описание обращения"><textarea name="body" rows={4} maxLength={4000} className={control}/></Field>
    <Field label="Файлы обращения"><Input type="file" name="files" accept="image/png,image/jpeg,text/plain,.txt" multiple/></Field>
    <p className="text-xs text-fg-muted">PNG, JPEG или UTF-8 TXT. До трёх файлов по 1 МБ, суммарно не более 1,5 МБ. Не прикрепляйте пароли, ключи и чужие персональные данные.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required/><span>Согласен передать службе поддержки содержание только этого обращения. Это не разрешает вход в мой кабинет.</span></label>
    <Button type="submit" variant="primary" loading={busy}>Создать обращение</Button><Feedback notice={notice}/>
  </form>;
}
function Files({side,id,files,reason}:{side:SupportSide;id:string;files:SupportFile[];reason?:string}){
  const [err,setErr]=useState("");
  async function download(f:SupportFile){
    setErr("");
    try{
      const response=await fetch(`/api/platform-management/support/download/${side}/${id}/${f.id}`,{
        cache:"no-store",headers:reason?{"X-Support-Reason":encodeURIComponent(reason)}:undefined,
      });
      if(!response.ok)throw new Error(response.status===404||response.status===403?
        "Вложение недоступно с текущими правами.":"Не удалось скачать файл.");
      const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");
      a.href=url;a.download=f.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setErr(e instanceof Error?e.message:"Не удалось скачать файл.");}
  }
  return <>{files.map(f=><button type="button" key={f.id} className="block break-words underline" onClick={()=>void download(f)}>{f.filename}</button>)}
    {err&&<p className="text-danger" role="alert">{err}</p>}</>;
}
function ReplyForm({side,row,reason,changed}:{side:SupportSide;row:SupportDetail;reason?:string;changed:()=>void}){
  const [notice,setNotice]=useState<Notice>({});
  const [busy,start]=useTransition();
  const attempt=useRef("");
  return <form className={card} onChange={()=>{attempt.current="";}} onSubmit={e=>{
    e.preventDefault();setNotice({});
    const original=e.currentTarget;const f=new FormData(original);let files:File[];
    try{files=validateFiles(f.getAll("files"));}catch(err){setNotice({error:(err as Error).message});return;}
    const payload=new FormData();
    if(!attempt.current)attempt.current=crypto.randomUUID();
    payload.set("requestId",attempt.current);payload.set("body",String(f.get("body")||""));
    files.forEach(x=>payload.append("files",x));
    start(async()=>{
      const result=await supportReply(side,row.id,payload,reason);
      if(!result.ok){setNotice({error:result.error});return;}
      attempt.current="";original.reset();setNotice({status:"Сообщение сохранено в обращении."});changed();
    });
  }}>
    <Field label={side==="client"?"Сообщение в поддержку":"Ответ специалиста"}><textarea className={control} name="body" maxLength={4000} rows={3}/></Field>
    <Field label="Вложения сообщения"><Input name="files" type="file" accept="image/png,image/jpeg,text/plain,.txt" multiple disabled={busy}/></Field>
    <Button type="submit" variant="primary" loading={busy}>Отправить сообщение</Button><Feedback notice={notice}/>
  </form>;
}

function CaseActions({side,row,reason,people,changed}:{side:SupportSide;row:SupportDetail;reason?:string;people:Specialist[];changed:()=>void}){
  const [notice,setNotice]=useState<Notice>({});
  const [busy,start]=useTransition();
  const [specialist,setSpecialist]=useState(row.specialistId||"");
  const [priority,setPriority]=useState(row.priority);
  function operate(data:Record<string,unknown>){
    setNotice({});
    start(async()=>{
      const response=await supportAction(side,row.id,data,reason);
      if(!response.ok){setNotice({error:response.error});return;}
      setNotice({status:"Изменение сохранено."});changed();
    });
  }
  return <section aria-label="Действия с обращением" className={card}>
    {side==="internal"&&<div className="grid items-end gap-3 sm:grid-cols-2">
      <div className="space-y-2">
        <Field label="Специалист"><select value={specialist} onChange={e=>setSpecialist(e.target.value)} className={control}>
          <option value="">Без назначения</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></Field>
        <Button type="button" loading={busy} disabled={row.state==="closed"} onClick={()=>operate({action:"assign",specialistId:specialist||null})}>Назначить специалиста</Button>
      </div>
      <div className="space-y-2">
        <Field label="Изменить приоритет"><select value={priority} onChange={e=>setPriority(e.target.value)} className={control}>{selectItems(supportPriorities)}</select></Field>
        <Button type="button" loading={busy} onClick={()=>operate({action:"priority",priority})}>Сохранить приоритет</Button>
      </div>
    </div>}
    <Button type="button" loading={busy} onClick={()=>operate({action:row.state==="closed"?"reopen":"close"})}>
      {row.state==="closed"?"Открыть обращение заново":"Закрыть обращение"}
    </Button>
    <Feedback notice={notice}/>
  </section>;
}
function CaseDetail({side,row,reason,people,changed}:{side:SupportSide;row:SupportDetail;reason?:string;people:Specialist[];changed:()=>void}){
  const [older,setOlder]=useState<SupportMessage[]>([]);
  const [cursor,setCursor]=useState<string|null|undefined>();
  const [failure,setFailure]=useState("");
  const [busy,start]=useTransition();
  const before=cursor===undefined?row.before:cursor;
  const messages=[...older,...row.messages.filter(m=>!older.some(x=>x.id===m.id))];
  return <section className={card} aria-label="Карточка обращения">
    <h2 className="font-display text-xl break-words">{row.subject}</h2>
    <p className="text-sm">{label(supportCategories,row.category)} · {label(supportPriorities,row.priority)} · <span aria-label="Статус обращения">{label(supportStates,row.state)}</span></p>
    {row.specialist&&<p className="text-sm">Специалист: {row.specialist}</p>}
    {row.companyName&&<p className="text-sm">Компания: {row.companyName}. Согласие на тикет: {row.consentAt?stamp(row.consentAt):"не подтверждено"}.</p>}
    {row.firstResponseAt&&<p className="text-xs text-fg-muted">Первый ответ: {stamp(row.firstResponseAt)}.</p>}
    {before&&<Button type="button" loading={busy} onClick={()=>start(async()=>{
      const response=await supportDetail(side,row.id,reason,before);
      if(!response.ok){setFailure(response.error);return;}
      setOlder(old=>[...response.data.messages,...old]);setCursor(response.data.before);
    })}>Предыдущие сообщения</Button>}
    {failure&&<p role="alert" className="text-danger">{failure}</p>}
    <ol aria-label="Переписка в обращении" className="space-y-3">
      {messages.map(msg=><li className="rounded-md border border-line p-3 text-sm" key={msg.id}>
        <p className="text-xs text-fg-muted">{msg.side==="support"?"Специалист поддержки":"Клиент"} · <time>{stamp(msg.createdAt)}</time></p>
        <p className="whitespace-pre-wrap break-words">{msg.body}</p>
        <Files side={side} reason={reason} id={row.id} files={msg.files}/>
      </li>)}
    </ol>
    {row.state!=="closed"&&<ReplyForm side={side} row={row} reason={reason} changed={changed}/>}
    <CaseActions side={side} row={row} reason={reason} people={people} changed={changed}/>
    <details className={card}><summary>История обращения</summary><ul>
      {row.history.map(x=><li key={x.id} className="text-sm">
        <time>{stamp(x.createdAt)}</time> · {label(supportEvents,x.event)} · {x.side==="support"?"Поддержка":"Клиент"}
        {x.previous.status&&x.current.status&&x.previous.status!==x.current.status&&` · ${label(supportStates,x.previous.status)} → ${label(supportStates,x.current.status)}`}
      </li>)}
    </ul></details>
  </section>;
}

export function SupportView({side,initial,first,people}:{
  side:SupportSide;initial:SupportPage;first?:SupportDetail|null;people:Specialist[];
}){
  const [list,setList]=useState(initial);
  const [filters,setFilters]=useState<SupportFilters>({});
  const [row,setRow]=useState<SupportDetail|null>(first||null);
  const [selected,setSelected]=useState<string|null>(first?.id||null);
  const [reason,setReason]=useState("");
  const [usedReason,setUsedReason]=useState("");
  const [notice,setNotice]=useState<Notice>({});
  const [open,setOpen]=useState(false);
  const [busy,start]=useTransition();
  const requestSeq=useRef(0);
  const inFlight=useRef(false);
  const client=side==="client";
  async function loadList(value=filters){
    const result=await supportList(side,value);
    if(result.ok)setList(result.data);
    else setNotice({error:result.error});
  }
  async function show(id:string,why?:string){
    const current=++requestSeq.current;
    const result=await supportDetail(side,id,why);
    if(requestSeq.current!==current)return;
    if(!result.ok){setRow(null);setNotice({error:result.error});return;}
    setNotice({});setRow(result.data);
    if(client){
      const url=new URL(window.location.href);url.searchParams.set("open",id);
      window.history.replaceState(null,"",url);
    }
  }
  function select(id:string){
    requestSeq.current++;setSelected(id);setNotice({});setRow(null);setUsedReason("");
    if(client)start(()=>show(id));
    else setReason("");
  }
  function changed(){
    start(async()=>{
      await Promise.all([loadList(),selected?show(selected,client?undefined:usedReason):undefined]);
    });
  }

  useEffect(()=>{
    if(!client||!selected)return;
    let stopped=false;
    const interval=window.setInterval(async()=>{
      if(stopped||document.visibilityState==="hidden"||inFlight.current)return;
      inFlight.current=true;
      try{
        const seq=requestSeq.current;
        const response=await supportDetail("client",selected);
        if(stopped||requestSeq.current!==seq)return;
        if(response.ok)setRow(response.data);
        else if(response.status===403||response.status===404||response.status===401){setRow(null);setNotice({error:"Обращение недоступно."});}
      }finally{inFlight.current=false;}
    },5000);
    return()=>{stopped=true;window.clearInterval(interval);};
  },[client,selected]);

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-2xl">{client?"Поддержка":"Очередь поддержки"}</h1>
      {client?<Button type="button" variant="primary" onClick={()=>setOpen(!open)}>{open?"Скрыть форму":"Новое обращение"}</Button>:null}
    </div>
    <nav className="flex flex-wrap gap-4 text-sm underline" aria-label="Материалы поддержки">
      {client?<><Link href="/app/support/help">Справочные материалы</Link><Link href="/app/support/status">Состояние сервисов</Link></>:null}
    </nav>
    {!client&&<p className="text-sm text-fg-muted">В очереди показаны только общие данные. Открывать сам тикет и его вложения можно по указанной цели. Доступ в кабинет клиента не выдаётся.</p>}
    {open&&<OpenForm onOpened={item=>{setOpen(false);select(item.id);void loadList();}}/>}
    <form className="grid items-end gap-2 sm:grid-cols-4" onSubmit={e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      const next:SupportFilters={search:String(f.get("search")||""),status:String(f.get("status")||""),
        category:String(f.get("category")||""),priority:String(f.get("priority")||"")};
      setFilters(next);start(()=>loadList(next));
    }}>
      {client&&<Field label="Поиск по теме"><Input name="search" maxLength={100}/></Field>}
      <Field label="Фильтр статуса"><select name="status" className={control}><option value="">Все статусы</option>{selectItems(supportStates)}</select></Field>
      <Field label="Фильтр категории"><select name="category" className={control}><option value="">Все категории</option>{selectItems(supportCategories)}</select></Field>
      <Field label="Фильтр приоритета"><select name="priority" className={control}><option value="">Все приоритеты</option>{selectItems(supportPriorities)}</select></Field>
      <Button type="submit" loading={busy}>Найти обращения</Button>
    </form>
    <Feedback notice={notice}/>
    <div className="grid gap-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
      <section aria-label="Список обращений" className={card}>
        <p className="text-xs text-fg-muted">Найдено: {list.count}</p>
        {list.results.length===0?<p>Нет обращений.</p>:<ul className="space-y-2">{list.results.map(x=><li key={x.id}>
          <button type="button" aria-current={selected===x.id?"true":undefined} onClick={()=>select(x.id)}
            className="w-full rounded-md border border-line p-2 text-left hover:bg-bg-subtle">
            <span className="block break-words font-medium">{x.subject||`Тикет ${x.id.slice(0,8)}`}</span>
            <span className="block text-xs">{label(supportCategories,x.category)} · {label(supportPriorities,x.priority)} · {label(supportStates,x.state)}</span>
          </button>
        </li>)}</ul>}
        <nav aria-label="Страницы обращений" className="flex gap-2">
          {list.previous&&<Button type="button" onClick={()=>{const next={...filters,offset:String(Math.max(0,Number(filters.offset||0)-25))};setFilters(next);start(()=>loadList(next));}}>Назад</Button>}
          {list.next&&<Button type="button" onClick={()=>{const next={...filters,offset:String(Number(filters.offset||0)+25)};setFilters(next);start(()=>loadList(next));}}>Далее</Button>}
        </nav>
      </section>
      <div className="min-w-0 space-y-3">
        {!client&&selected&&!row&&<form className={card} onSubmit={e=>{
          e.preventDefault();const why=reason.trim();setUsedReason(why);start(()=>show(selected,why));
        }}>
          <h2 className="font-medium">Доступ к тикету {selected.slice(0,8)}</h2>
          <Field label="Цель доступа к тикету"><Input value={reason} onChange={e=>setReason(e.target.value)} minLength={8} maxLength={150} required/></Field>
          <p className="text-xs text-fg-muted">Не вводите секреты или контакты. Цель будет записана в аудит.</p>
          <Button type="submit" loading={busy}>Открыть тикет</Button>
        </form>}
        {row&&<CaseDetail key={row.id} side={side} row={row} people={people} reason={client?undefined:usedReason} changed={changed}/>}
      </div>
    </div>
  </section>;
}

export function SupportHelpView({articles}:{articles:SupportArticle[]}){
  return <section className="space-y-4">
    <Link href="/app/support" className="underline">К обращениям</Link>
    <h1 className="font-display text-2xl">Справочные материалы</h1>
    <form action="/app/support/help" className="flex flex-wrap items-end gap-2">
      <Field label="Найти статью"><Input name="search" maxLength={100}/></Field><Button type="submit">Поиск</Button>
    </form>
    {articles.length===0?<p>Статьи не найдены.</p>:articles.map(a=><article key={a.id} className={card}>
      <h2 className="font-medium">{a.title}</h2><p className="text-sm">{a.text}</p>
    </article>)}
  </section>;
}

export function SupportStatusView({data}:{data:SupportHealth}){
  const names={api:"Ответ API",database:"База данных",cache:"Кеш",communicationsWorker:"Фоновый обработчик коммуникаций",externalProviders:"Внешние провайдеры"};
  const states={responding:"Ответ получен",available:"Проверка прошла",heartbeat_recent:"Получен свежий сигнал",
    degraded:"В последнем запуске зарегистрированы ошибки",stale:"Сигнал устарел",unavailable:"Проверка не прошла",not_verified:"Не проверено"};
  return <section className="space-y-4">
    <Link href="/app/support" className="underline">К обращениям</Link><h1 className="font-display text-2xl">Состояние сервисов</h1>
    <p className="text-sm text-fg-muted">Это снимок проверок, не история доступности и не гарантия SLA. Статус внешних каналов не выводится из успешной локальной проверки.</p>
    <div className={card}><p>Проверено: <time dateTime={data.checkedAt}>{stamp(data.checkedAt)}</time></p>
      <ul className="space-y-2">{data.components.map(c=><li key={c.key} className="flex flex-wrap gap-2 text-sm">
        <strong>{label(names,c.key)}</strong><span>{label(states,c.state)}</span>
      </li>)}</ul>
    </div>
    <a href="/app/support/status" className="inline-block underline">Проверить снова</a>
  </section>;
}

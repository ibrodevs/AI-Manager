"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Input } from "@all/ui";
import { archiveCRMContact, crmAddFile, crmComment, crmExport, crmFindDuplicates, crmImport, crmImportPreview, crmMerge, crmMergePreview,
  crmSetWorkflow, restoreCRMContact, saveCRMContact, saveCRMLead } from "@/lib/business-crm-actions";
import { allowedCRMStages, crmStages, type Assignee, type Contact, type ContactDetail, type ContactHistory, type CRMRole, type CRMStage,
  type CRMTransitions, type Lead, type LeadDetail, type Page, type Query } from "@/lib/business-crm-types";

const control = "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm";
const card = "min-w-0 rounded-xl border border-line bg-surface p-4 space-y-3";
const top = "flex flex-wrap items-center justify-between gap-3";
const systemSources: Record<string, string> = { manual: "Вручную", import: "Импорт", referral: "Рекомендация", web: "Сайт",
  phone: "Телефон", telegram: "Telegram", whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", widget: "Виджет", external: "Внешняя интеграция", demo: "Демо" };
const historyNames: Record<string, string> = { leads: "Заявка", calls: "Звонок", conversations: "Диалог", appointments: "Запись", messages: "Сообщение" };
const kinds: Record<string, string> = { other: "Другое", booking: "Запись", consultation: "Консультация", order: "Заказ", complaint: "Жалоба", reschedule: "Перенос", callback: "Обратный звонок" };
type Msg = { error?: string; note?: string };
function Feedback({ msg }: { msg: Msg }) {
  return <>{msg.error && <p role="alert" className="text-sm text-danger">{msg.error}</p>}{msg.note && <p role="status" className="text-sm text-fg-secondary">{msg.note}</p>}</>;
}
function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">{label}{children}</label>;
}
function href(path: string, prior: Query, patch: Query = {}) {
  const params = new URLSearchParams();
  for (const [k, val] of Object.entries({ ...prior, ...patch })) if (val) params.set(k, val);
  return params.size ? `${path}?${params}` : path;
}
function text(form: FormData, key: string) { return String(form.get(key) ?? "").trim(); }
function tags(form: FormData) { return text(form, "tags").split(",").map(s => s.trim()).filter(Boolean); }
function offset(q: Query) { return Math.max(0, Number(q.offset) || 0); }
function Paging({ page, path, q }: { page: Page<unknown>; path: string; q: Query }) {
  const at = offset(q);
  return <nav className="flex flex-wrap items-center gap-3 text-sm" aria-label="Страницы CRM">
    <span>{page.count ? `${at+1}–${Math.min(page.count, at+page.results.length)} из ${page.count}` : "0 результатов"}</span>
    {page.previous && <Link href={href(path, q, { offset: String(Math.max(0, at - 25)) })}>Назад</Link>}
    {page.next && <Link href={href(path, q, { offset: String(at + 25) })}>Далее</Link>}
  </nav>;
}
function Assignees({ list, value, me, role }: { list: Assignee[]; value?: string | null; me: string; role: CRMRole }) {
  return <F label="Ответственный"><select name="assigneeId" className={control} defaultValue={value || (role === "staff" ? me : "")}>
    {role !== "staff" && <option value="">Не назначен</option>}
    {list.map(({id, name}) => <option value={id} key={id}>{name}{id === me ? " (я)" : ""}</option>)}
  </select></F>;
}
function dateLabel(raw: string) { return new Date(raw).toLocaleString("ru-RU"); }
function localDate(raw?: string | null) {
  if (!raw) return "";
  const d = new Date(raw);
  return new Date(d.getTime() - d.getTimezoneOffset()*60_000).toISOString().slice(0,16);
}
function csvDownload(content: string, name: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href=url; a.download=name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
function ExportButton({ resource, q }: {resource:"contacts"|"leads"; q:Query}) {
  const [msg,setMsg]=useState<Msg>({}); const [busy,start]=useTransition();
  return <div className="space-y-2">
    <Button type="button" loading={busy} onClick={()=>start(async()=>{
      const r=await crmExport(resource,q); if(!r.ok){setMsg({error:r.error});return;}
      csvDownload(r.data.csv,`${resource}.csv`);
    })}>Экспорт CSV</Button><Feedback msg={msg}/>
  </div>;
}

function ContactForm({ row, role, me, people, q }: {row?:Contact; role:CRMRole; me:string; people:Assignee[]; q:Query}) {
  const router=useRouter(); const [busy,start]=useTransition(); const [msg,setMsg]=useState<Msg>({});
  return <form className={card} onSubmit={e=>{
    e.preventDefault(); const f=new FormData(e.currentTarget);
    const data={name:text(f,"name"),phone:text(f,"phone")||null,email:text(f,"email"), organization:text(f,"organization"),
      source:text(f,"source")||"manual", tags:tags(f), channels:f.getAll("channels"), assigneeId:text(f,"assigneeId")||null};
    start(async()=>{ const r=await saveCRMContact(row?.id||null,data);
      if(!r.ok){setMsg({error:r.error});return;}
      setMsg({note:"Контакт сохранён."}); router.push(href("/app/contacts",q,{open:r.data.id,create:undefined})); router.refresh();
    });
  }}>
    <h2 className="font-display text-lg">{row ? "Редактировать контакт" : "Новый контакт"}</h2>
    <div className="grid gap-3 md:grid-cols-2">
      <F label="Имя контакта"><Input name="name" defaultValue={row?.name} required maxLength={100}/></F>
      <F label="Телефон"><Input type="tel" name="phone" defaultValue={row?.phone??""} maxLength={32}/></F>
      <F label="Email контакта"><Input type="email" name="email" defaultValue={row?.email} maxLength={254}/></F>
      <F label="Организация"><Input name="organization" defaultValue={row?.organization} maxLength={160}/></F>
      <F label="Источник контакта"><select name="source" className={control} defaultValue={row?.source||"manual"}>{Object.entries(systemSources).filter(([k])=>k!=="demo").map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></F>
      <F label="Метки через запятую"><Input name="tags" defaultValue={row?.tags.join(", ")} maxLength={400}/></F>
      <Assignees list={people} value={row?.assigneeId} role={role} me={me}/>
      <fieldset className="flex flex-wrap gap-2"><legend className="text-sm">Каналы контакта</legend>{["phone","telegram","whatsapp","instagram","facebook","widget","email"].map(k=><label className="text-sm" key={k}><input type="checkbox" name="channels" value={k} defaultChecked={row?.channels.includes(k) ?? k==="phone"}/> {systemSources[k]||"Email"}</label>)}</fieldset>
    </div>
    <p className="text-xs text-fg-muted">Укажите телефон в международном формате или email.</p>
    <Button type="submit" loading={busy} variant="primary">{row?"Сохранить контакт":"Создать контакт"}</Button><Feedback msg={msg}/>
  </form>;
}

function Comment({ id, resource }: { id:string; resource:"contacts"|"leads" }) {
  const [value,setValue]=useState(""); const [msg,setMsg]=useState<Msg>({}); const [busy,start]=useTransition(); const router=useRouter();
  return <form className="space-y-2" onSubmit={e=>{e.preventDefault();start(async()=>{
    const r=await crmComment(resource,id,value); if(!r.ok){setMsg({error:r.error});return;}
    setValue(""); setMsg({note:"Комментарий добавлен."}); router.refresh();
  });}}>
    <F label="Комментарий"><textarea className={control} value={value} onChange={e=>setValue(e.target.value)} maxLength={2000} required/></F>
    <Button type="submit" loading={busy}>Добавить комментарий</Button><Feedback msg={msg}/>
  </form>;
}

function ImportPanel() {
  const [csv,setCsv]=useState(""); const [msg,setMsg]=useState<Msg>({}); const [preview,setPreview]=useState<{valid:number;errors:{row:number;message:string}[];confirmation:string|null}>();
  const [busy,start]=useTransition(); const router=useRouter();
  return <details className={card}><summary>Импорт контактов из CSV</summary>
    <p className="text-sm text-fg-muted">До 250 записей. Заголовок: name,phone,email,organization,source,tags. Метки в колонке tags разделяются символом |.</p>
    <F label="CSV-файл"><Input type="file" accept=".csv,text/csv,text/plain" onChange={async e=>{
      const f=e.target.files?.[0]; setPreview(undefined); if(!f)return;
      if(f.size>150000){setMsg({error:"CSV не должен превышать 150 КБ."});return;}
      setCsv(await f.text()); setMsg({});
    }}/></F>
    <F label="Текст CSV"><textarea className={control} rows={4} value={csv} maxLength={150000} onChange={e=>{setCsv(e.target.value); setPreview(undefined);}}/></F>
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={!csv.trim()} loading={busy} onClick={()=>start(async()=>{
        const r=await crmImportPreview(csv); if(!r.ok){setMsg({error:r.error});return;} setMsg({}); setPreview(r.data);
      })}>Проверить импорт</Button>
      {preview?.confirmation && <Button type="button" loading={busy} onClick={()=>start(async()=>{
        const r=await crmImport(csv,preview.confirmation!); if(!r.ok){setMsg({error:r.error});return;}
        setMsg({note:`Импортировано: ${r.data.imported}.`});setPreview(undefined);setCsv("");router.refresh();
      })}>Подтвердить импорт</Button>}
    </div>
    {preview&&<div><p>Корректных строк: {preview.valid}</p>{preview.errors.length>0&&<ul>{preview.errors.map(x=><li key={x.row}>Строка {x.row}: {x.message}</li>)}</ul>}</div>}
    <Feedback msg={msg}/>
  </details>;
}

function MergePanel({ row, others }: {row:Contact;others:Contact[]}) {
  const router=useRouter(); const [msg,setMsg]=useState<Msg>({}); const [candidate,setCandidate]=useState("");
  const [lookup,setLookup]=useState(""); const [matches,setMatches]=useState<Contact[]>(others); const [busy,start]=useTransition();
  const [preview,setPreview]=useState<{primary:Contact;duplicate:Contact;moves:Record<string,number>;confirmation:string}>();
  return <details className={card}><summary>Проверить и объединить дубль</summary>
    <p className="text-sm text-fg-muted">Объединение выполняет собственник после проверки. Название, ответственный и заполненные контакты основной карточки сохраняются. Вместе с записями переносится история; исходная карточка архивируется.</p>
    <div className="flex flex-wrap items-end gap-2">
      <F label="Найти возможный дубль"><Input value={lookup} placeholder="Имя, телефон или email" maxLength={100} onChange={e=>setLookup(e.target.value)}/></F>
      <Button type="button" loading={busy} disabled={!lookup.trim()} onClick={()=>start(async()=>{
        const r=await crmFindDuplicates(lookup); if(!r.ok){setMsg({error:r.error});return;}
        setMatches(r.data.results.filter(x=>x.id!==row.id));setCandidate("");setPreview(undefined);
      })}>Искать дубли</Button>
    </div>
    <F label="Предполагаемый дубль"><select className={control} value={candidate} onChange={e=>{setCandidate(e.target.value);setPreview(undefined);}}>
      <option value="">Выберите контакт</option>{matches.filter(c=>c.id!==row.id).map(c=><option key={c.id} value={c.id}>{c.name} · {c.phone||c.email}</option>)}
    </select></F>
    <Button type="button" disabled={!candidate} loading={busy} onClick={()=>start(async()=>{
      const r=await crmMergePreview(row.id,candidate); if(!r.ok){setMsg({error:r.error});return;} setPreview(r.data);
    })}>Посмотреть изменения</Button>
    {preview&&<div className="space-y-2">
      <p>Основной: {preview.primary.name} ({preview.primary.phone||preview.primary.email}). Дубль: {preview.duplicate.name} ({preview.duplicate.phone||preview.duplicate.email}).</p>
      <p>Будет перенесено: {Object.entries(preview.moves).map(([k,n])=>`${historyNames[k]||"Комментарии"}: ${n}`).join(", ")}.</p>
      <Button type="button" variant="primary" loading={busy} onClick={()=>start(async()=>{
        const r=await crmMerge(preview.confirmation); if(!r.ok){setPreview(undefined);setMsg({error:r.error});return;}
        setPreview(undefined);setCandidate("");setMsg({note:"Карточки объединены, история сохранена."});router.refresh();
      })}>Подтвердить объединение</Button>
    </div>}<Feedback msg={msg}/>
  </details>;
}

export function CRMContacts({ page, selected, history, people, role, me, q }: {
  page:Page<Contact>;selected:ContactDetail|null;history:Page<ContactHistory>|null;people:Assignee[];role:CRMRole;me:string;q:Query;
}) {
  const [msg,setMsg]=useState<Msg>({});const [busy,start]=useTransition();const router=useRouter();
  return <div className="min-w-0 space-y-4">
    <div className={top}><h1 className="font-display text-2xl">Контакты</h1><Link className="rounded-md border border-line px-3 py-2 text-sm" href={href("/app/contacts",q,{create:"1",open:undefined})}>Новый контакт</Link></div>
    <form className="grid gap-2 sm:grid-cols-4" action="/app/contacts">
      <F label="Имя, телефон, email или организация"><Input name="search" defaultValue={q.search} maxLength={100}/></F>
      <F label="Фильтр по метке"><Input name="tag" defaultValue={q.tag} maxLength={40}/></F>
      <F label="Фильтр по источнику"><select name="source" className={control} defaultValue={q.source||""}><option value="">Все</option>{Object.entries(systemSources).filter(([k])=>k!=="demo").map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></F>
      <F label="Фильтр по ответственному"><select name="assigneeId" className={control} defaultValue={q.assigneeId||""}><option value="">Все</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></F>
      {role==="owner"&&<label className="flex items-center gap-2 text-sm"><input name="archived" value="1" type="checkbox" defaultChecked={q.archived==="1"}/>В архиве</label>}
      <div className="self-end"><Button type="submit">Найти контакты</Button></div>
    </form>
    <PaginationData page={page} q={q} path="/app/contacts">
      <ul className="divide-y divide-line">{page.results.map(c=><li key={c.id} className="py-2">{c.archivedAt ? <><span className="font-medium">{c.name||c.phone||c.email}</span>{" "}<Button type="button" loading={busy} onClick={()=>start(async()=>{
        const r=await restoreCRMContact(c.id);if(!r.ok){setMsg({error:r.error});return;}
        setMsg({note:"Контакт восстановлен."});router.refresh();
      })}>Восстановить контакт</Button></> : <Link className="font-medium underline-offset-4 hover:underline" href={href("/app/contacts",q,{open:c.id,create:undefined})}>{c.name||c.phone||c.email}</Link>}
        <span className="ml-3 text-sm text-fg-muted">{c.phone||c.email} {c.organization}</span></li>)}</ul>
    </PaginationData>
    {!selected&&<Feedback msg={msg}/>}
    {q.create&&<ContactForm role={role} people={people} me={me} q={q}/>}
    {selected&&<section key={selected.id} className={card} aria-label="Карточка клиента">
      <div className={top}><h2 className="font-display text-xl">{selected.name}</h2>
        <Link href={href("/app/leads",{contact:selected.id,create:"1"})}>Создать заявку</Link></div>
      <p>{selected.phone||"Без телефона"} · {selected.email||"Без email"}</p>
      {selected.canEdit&&<ContactForm row={selected} role={role} people={people} me={me} q={q}/>}
      <h3 className="font-medium">История клиента</h3>
      <nav aria-label="Виды событий клиента" className="flex flex-wrap gap-3 text-sm">
        <Link href={href("/app/contacts",q,{historyKind:undefined,historyOffset:undefined})}>Последние события</Link>
        {Object.entries(historyNames).map(([kind,label])=><Link key={kind} href={href("/app/contacts",q,{historyKind:kind,historyOffset:undefined})}>{label}</Link>)}
      </nav>
      {!(history?.results||selected.history).length?<p className="text-sm text-fg-muted">Обращений пока нет.</p>:<ul className="flex flex-col gap-2">{(history?.results||selected.history).map(x=><li className="text-sm" key={`${x.kind}:${x.id}`}>
        {historyNames[x.kind]} · {x.kind==="leads"?<Link href={href("/app/leads",{open:x.id})}>{x.label}</Link>:x.label} · <time>{dateLabel(x.at)}</time>
      </li>)}</ul>}
      {!!history&&(history.next||history.previous)&&<nav aria-label="Страницы истории" className="flex gap-3 text-sm">
        {history.previous&&<Link href={href("/app/contacts",q,{historyOffset:String(Math.max(0,Number(q.historyOffset||0)-25))})}>Предыдущие события</Link>}
        {history.next&&<Link href={href("/app/contacts",q,{historyOffset:String(Number(q.historyOffset||0)+25)})}>Следующие события</Link>}
      </nav>}
      <h3 className="font-medium">Комментарии</h3><ul>{selected.notes.map(n=><li className="whitespace-pre-wrap break-words" key={n.id}>{n.text}</li>)}</ul>
      {selected.canEdit&&<Comment resource="contacts" id={selected.id}/>}
      {role==="owner"&&<>
        <MergePanel row={selected} others={page.results}/>
        <details className={card}><summary>Архивировать контакт</summary><p>История сохраняется. Контакт скрывается из активного списка.</p>
          <Button type="button" loading={busy} onClick={()=>start(async()=>{const r=await archiveCRMContact(selected.id);if(!r.ok){setMsg({error:r.error});return;} router.push("/app/contacts");router.refresh();})}>Подтвердить архивирование</Button><Feedback msg={msg}/>
        </details>
      </>}
    </section>}
    {role!=="staff"&&<ImportPanel/>}{role==="owner"&&<ExportButton resource="contacts" q={q}/>}
  </div>;
}
function PaginationData({page,q,path,children}: {page:Page<unknown>;q:Query;path:string;children:React.ReactNode}) {
  return <section className={card}>{page.results.length?children:<p className="text-sm text-fg-muted">Нет результатов.</p>}<Paging page={page} path={path} q={q}/></section>;
}

function LeadForm({ row, role, me, people, contacts, labels, transitions, q }: {row?: Lead; role:CRMRole;me:string;people:Assignee[];contacts:Contact[];labels:Record<CRMStage,string>;transitions:CRMTransitions;q:Query}) {
  const isStaffEdit=!!row&&role==="staff";
  const router=useRouter();const [msg,setMsg]=useState<Msg>({});const [busy,start]=useTransition();
  return <form className={card} onSubmit={e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    const due=text(f,"dueAt");
    const data:Record<string,unknown>={assigneeId:text(f,"assigneeId")||null,status:text(f,"status")};
    if(!isStaffEdit) Object.assign(data,{title:text(f,"title"),type:text(f,"type"),priority:text(f,"priority"),
      tags:tags(f),contactId:text(f,"contactId")||null,...(due?{dueAt:new Date(due).toISOString()}:row?{dueAt:null}:{} )});
    if(!row&&(text(f,"newName")||text(f,"newPhone")||text(f,"newEmail"))) data.newContact = {
      name:text(f,"newName"), phone:text(f,"newPhone")||null, email:text(f,"newEmail"),
      channels:text(f,"newPhone")?["phone"]:["email"],
    };
    start(async()=>{ const r=await saveCRMLead(row?.id||null,data);if(!r.ok){setMsg({error:r.error});return;}
      setMsg({note:"Заявка сохранена."});router.push(href("/app/leads",q,{open:r.data.id,create:undefined,contact:undefined}));router.refresh();
    });
  }}>
    <h2 className="font-display text-lg">{row?"Редактировать заявку":"Новая заявка"}</h2>
    <div className="grid gap-3 md:grid-cols-2">
      {!isStaffEdit&&<>
        <F label="Заголовок заявки"><Input name="title" defaultValue={row?.title} maxLength={200} required/></F>
        <F label="Тип заявки"><select name="type" className={control} defaultValue={row?.type||"other"}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></F>
        <F label="Контакт"><select name="contactId" className={control} defaultValue={row?.contactId||q.contact||""}><option value="">Не указан</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name||c.phone||c.email}</option>)}</select></F>
        <F label="Приоритет"><select name="priority" className={control} defaultValue={row?.priority||"normal"}><option value="normal">Обычный</option><option value="urgent">Срочный</option></select></F>
        <F label="Срок обработки (местное время)"><Input name="dueAt" type="datetime-local" defaultValue={localDate(row?.dueAt)}/></F>
        <F label="Метки через запятую"><Input name="tags" defaultValue={row?.tags.join(", ")} maxLength={400}/></F>
      </>}
      <Assignees list={people} value={row?.assigneeId} role={role} me={me}/>
      <F label="Статус"><select name="status" className={control} defaultValue={row?.status||"new"}>{allowedCRMStages(row?.status||"new",transitions).map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></F>
    </div>
    {!row&&<details className={card}><summary>Добавить нового клиента вместе с заявкой</summary>
      <p className="text-sm text-fg-muted">Заполните имя и телефон или email, если не выбран существующий контакт.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <F label="Имя нового клиента"><Input name="newName" maxLength={100}/></F>
        <F label="Телефон нового клиента"><Input name="newPhone" type="tel" maxLength={32}/></F>
        <F label="Email нового клиента"><Input name="newEmail" type="email" maxLength={254}/></F>
      </div>
    </details>}
    <Button variant="primary" type="submit" loading={busy}>{row?"Сохранить заявку":"Создать заявку"}</Button><Feedback msg={msg}/>
  </form>;
}
function LeadFileForm({ id }: { id:string }) {
  const [msg,setMsg]=useState<Msg>({});const [busy,start]=useTransition();const router=useRouter();
  return <form className="space-y-2" onSubmit={e=>{
    e.preventDefault();const form=e.currentTarget;const f=new FormData(form);
    const file=f.get("file"); if(!(file instanceof File)||!file.size||file.size>1024*1024){setMsg({error:"Файл должен быть не более 1 МБ."});return;}
    start(async()=>{const r=await crmAddFile(id,f);if(!r.ok){setMsg({error:r.error});return;}form.reset();setMsg({note:"Файл загружен."});router.refresh();});
  }}>
    <F label="Вложение заявки"><Input type="file" name="file" accept="image/png,image/jpeg,text/plain,.txt" required/></F>
    <p className="text-xs text-fg-muted">PNG, JPEG или TXT, до 1 МБ; не более 5 файлов на заявку.</p>
    <Button type="submit" loading={busy}>Добавить файл</Button><Feedback msg={msg}/>
  </form>;
}
function DragBoard({page, labels, transitions, q}: {page:Page<Lead>;labels:Record<CRMStage,string>;transitions:CRMTransitions;q:Query}) {
  const router=useRouter();const [msg,setMsg]=useState<Msg>({});const [busy,start]=useTransition();
  function move(id:string,status:CRMStage){
    const lead = page.results.find(row=>row.id===id);
    if (!lead || status===lead.status) return;
    if (!allowedCRMStages(lead.status,transitions).includes(status)) {
      setMsg({error:"Этот переход не настроен для вашей компании."}); return;
    }
    start(async()=>{const r=await saveCRMLead(id,{status});if(!r.ok){setMsg({error:r.error});return;}
      setMsg({note:`Статус сохранён: ${labels[status]}.`});router.refresh();});
  }
  return <><div className="flex gap-3 overflow-x-auto" aria-label="Канбан заявок">
    {crmStages.map(status=><section key={status} className="w-52 shrink-0 space-y-2 rounded-xl border border-line p-2"
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData("application/crm-id");if(page.results.some(x=>x.id===id))move(id,status);}}>
      <h3 className="font-medium">{labels[status]}</h3>
      {page.results.filter(r=>r.status===status).map(r=><article key={r.id} className={card} draggable onDragStart={e=>e.dataTransfer.setData("application/crm-id",r.id)}>
        <Link href={href("/app/leads",q,{open:r.id})} className="break-words">{r.title}</Link>
        <label className="block text-xs">Переместить заявку<select aria-label={`Переместить ${r.title}`} className={control} value={r.status} disabled={busy} onChange={e=>move(r.id,e.target.value as CRMStage)}>
          {allowedCRMStages(r.status,transitions).map(k=><option key={k} value={k}>{labels[k]}</option>)}
        </select></label>
      </article>)}
    </section>)}
  </div><Feedback msg={msg}/></>;
}
function StatusSettings({ labels, transitions }: {labels:Record<CRMStage,string>;transitions:CRMTransitions}) {
  const router=useRouter();const [msg,setMsg]=useState<Msg>({});const [busy,start]=useTransition();
  return <details className={card}><summary>Настроить статусы и переходы</summary>
    <p className="text-sm text-fg-muted">Отметьте, куда можно переместить заявку из каждого статуса. Все статусы должны быть достижимы из новой заявки; из каждого должен существовать путь к завершению.</p>
    <form className="space-y-3" onSubmit={e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      const labelsEdited = Object.fromEntries(crmStages.map(k=>[k,text(f,k)])) as Record<CRMStage,string>;
      const graph = Object.fromEntries(crmStages.map(k=>[k,crmStages.filter(t=>f.getAll(`transition-${k}`).includes(t))])) as CRMTransitions;
      start(async()=>{const r=await crmSetWorkflow(labelsEdited,graph);if(!r.ok){setMsg({error:r.error});return;}setMsg({note:"Статусы и переходы сохранены."});router.refresh();});
    }}>
      <div className="grid gap-2 sm:grid-cols-2">
        {crmStages.map(k=><fieldset key={k} className={card}>
          <legend className="font-medium">{labels[k]}</legend>
          <F label={`Название: ${labels[k]}`}><Input name={k} required maxLength={45} defaultValue={labels[k]}/></F>
          <p className="text-xs text-fg-muted">Разрешить переходы в:</p>
          <div className="flex flex-wrap gap-2 text-sm">
            {crmStages.filter(t=>t!==k).map(t=><label className="inline-flex items-center gap-1" key={t}>
              <input type="checkbox" name={`transition-${k}`} value={t} defaultChecked={transitions[k].includes(t)}/> {labels[t]}
            </label>)}
          </div>
        </fieldset>)}
      </div>
      <Button loading={busy} type="submit">Сохранить настройки статусов</Button><Feedback msg={msg}/>
    </form>
  </details>;
}

export function CRMLeads({ page, selected, people, contacts, role, me, labels, transitions, q }: {
  page:Page<Lead>;selected:LeadDetail|null;people:Assignee[];contacts:Contact[];role:CRMRole;me:string;labels:Record<CRMStage,string>;transitions:CRMTransitions;q:Query;
}) {
  return <div className="min-w-0 space-y-4">
    <div className={top}><h1 className="font-display text-2xl">Заявки</h1><Link className="rounded-md border border-line px-3 py-2 text-sm" href={href("/app/leads",q,{create:"1",open:undefined})}>Новая заявка</Link></div>
    <form action="/app/leads" className="grid gap-2 sm:grid-cols-4">
      {q.view&&<input type="hidden" name="view" value={q.view}/>}
      <F label="Поиск заявок"><Input name="search" defaultValue={q.search} maxLength={100}/></F>
      <F label="Фильтр по статусу"><select name="status" className={control} defaultValue={q.status||""}><option value="">Все</option>{crmStages.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></F>
      <F label="Фильтр по приоритету"><select name="priority" className={control} defaultValue={q.priority||""}><option value="">Все</option><option value="normal">Обычный</option><option value="urgent">Срочный</option></select></F>
      <F label="Фильтр по ответственному"><select name="assigneeId" className={control} defaultValue={q.assigneeId||""}><option value="">Все</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></F>
      <div className="self-end"><Button type="submit">Найти заявки</Button></div>
    </form>
    <nav className="flex gap-4 text-sm" aria-label="Вид заявок"><Link href={href("/app/leads",q,{view:undefined})}>Таблица</Link><Link href={href("/app/leads",q,{view:"kanban"})}>Канбан</Link></nav>
    <PaginationData page={page} q={q} path="/app/leads">
      {q.view==="kanban"?<DragBoard page={page} q={q} labels={labels} transitions={transitions}/>:<div className="overflow-x-auto"><table className="w-full table-auto text-left text-sm"><thead><tr><th>Номер и название</th><th>Статус</th><th>Ответственный</th><th>Приоритет</th></tr></thead>
        <tbody>{page.results.map(r=><tr className="border-t border-line" key={r.id}><td className="py-2"><Link className="underline-offset-4 hover:underline" href={href("/app/leads",q,{open:r.id,create:undefined})}>#{r.number} {r.title}</Link></td><td>{labels[r.status]}</td><td>{people.find(p=>p.id===r.assigneeId)?.name||"Не указан"}</td><td>{r.priority==="urgent"?"Срочный":"Обычный"}</td></tr>)}</tbody></table></div>}
    </PaginationData>
    {q.create&&<LeadForm contacts={contacts} people={people} role={role} me={me} labels={labels} transitions={transitions} q={q}/>}
    {selected&&<section key={selected.id} className={card} aria-label="Карточка заявки">
      <div className={top}><h2 className="font-display text-xl">{selected.title}</h2><span className="font-medium">{labels[selected.status]}</span></div>
      <p className="text-sm text-fg-muted">#{selected.number} · {systemSources[selected.source]||selected.source}</p>
      {selected.contact&&<Link href={href("/app/contacts",{open:selected.contact.id})}>Контакт: {selected.contact.name}</Link>}
      <LeadForm row={selected} contacts={contacts} people={people} role={role} me={me} labels={labels} transitions={transitions} q={q}/>
      <h3 className="font-medium">Файлы</h3>
      <ul>{selected.files.map(f=><li key={f.id}><a href={`/api/business/crm/leads/${selected.id}/files/${f.id}`} download>{f.name}</a></li>)}</ul>
      <LeadFileForm id={selected.id}/>
      <h3 className="font-medium">История заявки</h3>
      <ul className="space-y-2">{selected.history.map(ev=><li key={ev.id} className="whitespace-pre-wrap break-words text-sm">
        <time>{dateLabel(ev.at)}</time> · {ev.comment||
          (ev.before.status&&ev.after.status&&ev.before.status!==ev.after.status
            ? `${labels[ev.before.status as CRMStage]||ev.before.status} → ${labels[ev.after.status as CRMStage]||ev.after.status}`
            : ({ created:"Заявка создана", field:"Изменены поля", file:"Добавлен файл" } as Record<string,string>)[ev.action]||ev.action)}
      </li>)}</ul><Comment id={selected.id} resource="leads"/>
    </section>}
    {role==="owner"&&<><StatusSettings labels={labels} transitions={transitions}/><ExportButton resource="leads" q={q}/></>}
  </div>;
}

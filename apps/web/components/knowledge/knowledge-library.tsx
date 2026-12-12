"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button, Field, Input, Select, Textarea } from "@all/ui";
import { discardKnowledgeEntry, importBusinessServices, previewKnowledgeFile, putKnowledgeEntry, uploadKnowledgeFile } from "@/lib/knowledge-business-actions";
import { knowledgeKinds, type Change, type Entry, type EntryInput, type KnowledgeKind, type Preview } from "@/lib/knowledge-business-types";

const blank:EntryInput={kind:"faq",title:"",category:"",tags:[],body:"",assistantAllowed:false};
const fileTypes=".pdf,.docx,.txt,.csv,.xlsx";

export function KnowledgeLibrary({entries,page,next,count,filters,history,canEdit}:{entries:Entry[];page:number;next:number|null;count:number;filters:Record<string,string>;history:Change[];canEdit:boolean}) {
  const router=useRouter();
  const [rows,setRows]=useState(entries);
  const [currentCount,setCurrentCount]=useState(count);
  const [editing,setEditing]=useState<Entry|null>(null);
  const [entry,setEntry]=useState<EntryInput>(blank);
  const [tags,setTags]=useState("");
  const [period,setPeriod]=useState({from:"",to:""});
  const [file,setFile]=useState<File>();
  const [preview,setPreview]=useState<Preview>();
  const [format,setFormat]=useState<"document"|"dialogue">("document");
  const [mapped,setMapped]=useState({name:"",price:"",duration:""});
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,start]=useTransition();
  const titles=Object.entries(knowledgeKinds);
  const tag=(filters.tag??"").toLowerCase(), query=(filters.q??"").toLowerCase();
  const match=(item:Entry)=>!item.archived && filters.archive!=="1" && (!filters.kind||filters.kind===item.kind)
    && (!filters.category||filters.category.toLowerCase()===item.category.toLowerCase())
    && (!tag||item.tags.some(value=>value.toLowerCase()===tag))
    && (!query||[item.title,item.body,item.category].some(value=>value.toLowerCase().includes(query)));
  const applySaved=(item:Entry)=>{
    const contains=rows.some(row=>row.id===item.id);
    const matches=match(item);
    setCurrentCount(total=>Math.max(0,total+Number(matches)-Number(contains)));
    setRows(current=>[...(matches?[item]:[]),...current.filter(row=>row.id!==item.id)].slice(0,25));
  };
  const remove=(id:string)=>{setRows(current=>current.filter(row=>row.id!==id));setCurrentCount(total=>Math.max(0,total-1));};
  const go=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const query=new URLSearchParams();
    new FormData(event.currentTarget).forEach((v,k)=>{if(typeof v==="string"&&v)query.set(k,v);});
    router.push(`/app/knowledge/library?${query}`);
  };
  const put=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    start(async()=>{
      setError("");setNotice("");
      const r=await putKnowledgeEntry({...entry,promotionPeriod:entry.kind==="promotion"?`${period.from} — ${period.to}`:undefined,tags:tags.split(",").map(x=>x.trim()).filter(Boolean)},editing?.id);
      if(!r.ok){setError(r.error);return;}
      applySaved(r.data);setNotice("Черновик сохранён.");setEditing(null);setEntry(blank);setTags("");setPeriod({from:"",to:""});
    });
  };
  const doFile=(action:"preview"|"save"|"services")=>{
    if(!file)return;
    if(file.size>1_800_000){setError("Для загрузки через браузер допустимо не более 1,8 МБ.");return;}
    start(async()=>{
      setError("");setNotice("");
      const data=new FormData();data.set("file",file);
      if(action==="preview"){
        const r=await previewKnowledgeFile(data);
        if(!r.ok){setError(r.error);setPreview(undefined);return;}
        setPreview(r.data);return;
      }
      if(action==="services"){
        Object.entries(mapped).forEach(([key,value])=>{if(value!=="")data.set(key,value);});
        const r=await importBusinessServices(data);
        if(!r.ok){setError(r.error);return;}
        setNotice(`Добавлено услуг: ${r.data.count}.`);
      }else{
        data.set("kind",format);
        const r=await uploadKnowledgeFile(data);
        if(!r.ok){setError(r.error);return;}
        applySaved(r.data);setNotice("Текст извлечён, запись сохранена в черновике.");
      }
      setPreview(undefined);
    });
  };
  return <main className="min-h-0 flex-1 overflow-y-auto p-5">
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <Link href="/app/knowledge" className="text-sm underline">Анкета и публикация</Link>
      <h1 className="font-display text-2xl">Каталог базы знаний</h1>
      <p className="text-sm text-fg-muted">Новые и изменённые записи остаются в черновике. Ассистент видит только отмеченные записи после публикации анкеты. Изменение разрешения требует новой публикации.</p>
      <form onSubmit={go} className="flex flex-wrap items-end gap-3">
        <Field label="Поиск по каталогу" htmlFor="kb-search"><Input name="q" id="kb-search" maxLength={120} defaultValue={filters.q}/></Field>
        <Field label="Категория" htmlFor="kb-category"><Input name="category" id="kb-category" maxLength={80} defaultValue={filters.category}/></Field>
        <Field label="Тег" htmlFor="kb-tag"><Input name="tag" id="kb-tag" maxLength={40} defaultValue={filters.tag}/></Field>
        <Field label="Тип" htmlFor="kb-kind"><Select id="kb-kind" name="kind" defaultValue={filters.kind??""}><option value="">Все</option>{titles.map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</Select></Field>
        <label className="text-sm"><input name="archive" type="checkbox" value="1" defaultChecked={filters.archive==="1"}/> Архив</label>
        <Button>Применить</Button>
      </form>
      {notice&&<p role="status" className="text-sm">{notice}</p>}
      {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
      <section aria-label="Записи базы знаний" className="grid gap-2">
        {!rows.length&&<p className="text-sm text-fg-muted">Записей нет.</p>}
        {rows.map(item=><article key={item.id} className="rounded-lg border border-line p-3">
          <h2 className="font-semibold">{item.title}</h2>
          <p className="text-xs text-fg-muted">{knowledgeKinds[item.kind]} · {item.category||"Без категории"} · {item.tags.join(", ")||"Без тегов"}</p>
          <p className="text-xs">{item.sourceName&&`Файл: ${item.sourceName} · `}{item.status==="ready"?"Текст готов":"Обработка не завершена"} · {item.assistantAllowed?"Разрешена для следующей публикации":"Не разрешена для ассистента"}</p>
          <details><summary className="text-xs">Текст записи</summary><pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs">{item.body}</pre></details>
          {canEdit&&<div className="mt-2 flex gap-2">
            {!item.archived&&<Button type="button" size="sm" onClick={()=>{setEditing(item);setEntry(item);setTags(item.tags.join(", "));const [from="",to=""]=(item.promotionPeriod??"").split(" — ");setPeriod({from,to});}}>Редактировать</Button>}
            <Button type="button" size="sm" loading={busy} onClick={()=>start(async()=>{
              setError("");const r=await discardKnowledgeEntry(item.id,"archive");if(!r.ok)setError(r.error);else remove(item.id);
            })}>{item.archived?"Восстановить":"Архивировать"}</Button>
            <Button type="button" size="sm" loading={busy} onClick={()=>{if(!window.confirm("Удалить запись из черновика?"))return;start(async()=>{setError("");const r=await discardKnowledgeEntry(item.id,"delete");if(!r.ok)setError(r.error);else remove(item.id);});}}>Удалить</Button>
          </div>}
        </article>)}
      </section>
      <nav aria-label="Страницы базы знаний" className="flex gap-3 text-xs">
        <span>Записей: {currentCount} · Страница {page}</span>
        {page>1&&<Link className="underline" href={`/app/knowledge/library?${new URLSearchParams({...filters,page:String(page-1)})}`}>Назад</Link>}
        {next!==null&&<Link className="underline" href={`/app/knowledge/library?${new URLSearchParams({...filters,page:String(next)})}`}>Дальше</Link>}
      </nav>
      {canEdit&&<>
        <form onSubmit={put} className="grid gap-3 rounded-lg border border-line p-4">
          <h2 className="font-semibold">{editing?"Редактирование записи":"Новая запись"}</h2>
          <Field label="Название записи" htmlFor="kb-entry-title"><Input id="kb-entry-title" required maxLength={160} value={entry.title} onChange={e=>setEntry({...entry,title:e.target.value})}/></Field>
          <Field label="Вид записи" htmlFor="kb-entry-kind"><Select id="kb-entry-kind" value={entry.kind} onChange={e=>setEntry({...entry,kind:e.target.value as KnowledgeKind})}>{titles.map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</Select></Field>
          {entry.kind==="promotion"&&<div className="flex flex-wrap gap-2">
            <Field label="Начало акции" htmlFor="kb-promo-from"><Input id="kb-promo-from" type="date" value={period.from} required onChange={e=>setPeriod({...period,from:e.target.value})}/></Field>
            <Field label="Окончание акции" htmlFor="kb-promo-to"><Input id="kb-promo-to" type="date" min={period.from||undefined} value={period.to} required onChange={e=>setPeriod({...period,to:e.target.value})}/></Field>
          </div>}
          <Field label="Категория записи" htmlFor="kb-entry-category"><Input id="kb-entry-category" maxLength={80} value={entry.category} onChange={e=>setEntry({...entry,category:e.target.value})}/></Field>
          <Field label="Теги через запятую" htmlFor="kb-entry-tags"><Input id="kb-entry-tags" maxLength={500} value={tags} onChange={e=>setTags(e.target.value)}/></Field>
          <Field label="Содержание" htmlFor="kb-entry-body"><Textarea id="kb-entry-body" maxLength={40000} rows={6} value={entry.body} onChange={e=>setEntry({...entry,body:e.target.value})}/></Field>
          <label className="text-sm"><input type="checkbox" checked={entry.assistantAllowed} onChange={e=>setEntry({...entry,assistantAllowed:e.target.checked})}/> Разрешить для опубликованной базы</label>
          <div className="flex gap-2"><Button variant="primary" loading={busy}>Сохранить запись</Button>{editing&&<Button type="button" onClick={()=>{setEditing(null);setEntry(blank);setTags("");setPeriod({from:"",to:""});}}>Отмена</Button>}</div>
        </form>
        <section className="grid gap-3 rounded-lg border border-line p-4">
          <h2 className="font-semibold">Документы и табличный импорт</h2>
          <Field label="Файл базы знаний" htmlFor="kb-file"><Input type="file" id="kb-file" accept={fileTypes} onChange={e=>{setFile(e.target.files?.[0]);setPreview(undefined);setMapped({name:"",price:"",duration:""});}}/></Field>
          <Button type="button" disabled={!file} loading={busy} className="self-start" onClick={()=>doFile("preview")}>Извлечь и открыть предпросмотр</Button>
          {preview&&<>
            <p className="text-sm">Текст готов · {preview.name}</p>
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded border border-line p-2 text-xs">{preview.text}</pre>
            <div className="flex flex-wrap items-end gap-2"><Field label="Назначение документа" htmlFor="kb-file-kind"><Select id="kb-file-kind" value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="document">Документ</option><option value="dialogue">Пример диалога</option></Select></Field><Button type="button" loading={busy} onClick={()=>doFile("save")}>Сохранить документ в черновик</Button></div>
            {!!preview.rows.length&&<div className="flex flex-wrap items-end gap-2">
              {(["name","price","duration"] as const).map(key=><Field key={key} label={{name:"Столбец названия",price:"Столбец цены",duration:"Столбец длительности"}[key]} htmlFor={`map-${key}`}><Select id={`map-${key}`} value={mapped[key]} onChange={e=>setMapped({...mapped,[key]:e.target.value})}><option value="">Не выбран</option>{preview.rows[0]?.map((value,i)=><option key={i} value={i}>{value||`Столбец ${i+1}`}</option>)}</Select></Field>)}
              <Button type="button" loading={busy} disabled={!mapped.name||!mapped.price} onClick={()=>doFile("services")}>Импортировать услуги</Button>
            </div>}
          </>}
        </section>
      </>}
      <section><h2 className="font-semibold">История изменений</h2><ul className="text-xs">{history.map(item=><li key={item.id} className="border-b border-line py-2"><time dateTime={item.createdAt}>{item.createdAt.slice(0,16).replace("T"," ")}</time> · {item.actor} · {item.action}</li>)}</ul></section>
    </div>
  </main>;
}

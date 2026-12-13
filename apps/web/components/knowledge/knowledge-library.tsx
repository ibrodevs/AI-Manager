"use client";

import Link from "next/link";
import { BackgroundServiceImport } from "./background-service-import";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { checkKnowledgeFile, enqueueKnowledgeFile } from "@/lib/knowledge-file-actions";
import { Button, Field, Input, Select, Textarea } from "@all/ui";
import { discardKnowledgeEntry, importBusinessServices, previewKnowledgeFile, putKnowledgeEntry, uploadKnowledgeFile } from "@/lib/knowledge-business-actions";
import { knowledgeKinds, type Change, type Entry, type EntryInput, type KnowledgeKind, type Preview } from "@/lib/knowledge-business-types";

const blank:EntryInput={kind:"faq",title:"",category:"",tags:[],body:"",assistantAllowed:false};
const fileTypes=".pdf,.docx,.txt,.csv,.xlsx";

export function KnowledgeLibrary({companyId,memberId,entries,page,next,count,filters,history,canEdit}:{companyId:string;memberId:string;entries:Entry[];page:number;next:number|null;count:number;filters:Record<string,string>;history:Change[];canEdit:boolean}) {
  const t = useTranslations("knowledgeLibrary");
  const locale = useLocale();
  const dates = useFormatter();
  const router=useRouter();
  const requestId = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [hidden, setHidden] = useState(false);
  const failure = (text: string) => setError(locale === "ru" ? text : t("operationFailed"));
  const statusText = (status: string) => t.has("status." + status) ? t("status." + status) : t("unknown");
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
  const titles=Object.keys(knowledgeKinds);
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
      if(!r.ok){failure(r.error);return;}
      applySaved(r.data);setNotice(t("saved"));setEditing(null);setEntry(blank);setTags("");setPeriod({from:"",to:""});
    });
  };
  function showFile(item: Entry) {
    applySaved(item);
    setHidden(!match(item));
    setNotice(statusText(item.status));
  }
  function refreshFile(id: string) {
    if (busy) return;
    start(async () => {
      setError(""); setNotice(""); setHidden(false);
      const result = await checkKnowledgeFile(companyId, id).catch(() => null);
      if (!result) { setError(t("unknown")); return; }
      if (!result.ok) {
        if (result.reason === "missing" || result.reason === "forbidden") remove(id);
        setError(t(result.reason)); return;
      }
      showFile(result.data);
    });
  }
  const doFile=(action:"preview"|"save"|"services"|"background")=>{
    if(!file || busy)return;
    if(!file.size || file.size>1_800_000){setNotice("");setError(t("invalidFile"));return;}
    start(async()=>{
      setError("");setNotice("");
      const data=new FormData();data.set("file",file);
      if (action === "background") {
        setHidden(false);
        // Same file + mode keeps its idempotency key when the HTTP reply is lost.
        requestId.current ??= crypto.randomUUID();
        data.set("kind", format);
        data.set("requestId", requestId.current);
        const result = await enqueueKnowledgeFile(companyId, data).catch(() => null);
        if (!result) { setError(t("unconfirmed")); return; }
        if (!result.ok) { setError(t(result.reason)); return; }
        showFile(result.data);
        setFile(undefined); setPreview(undefined); requestId.current = null;
        if (fileInput.current) fileInput.current.value = "";
        return;
      }
      if(action==="preview"){
        const r=await previewKnowledgeFile(data);
        if(!r.ok){failure(r.error);setPreview(undefined);return;}
        setPreview(r.data);return;
      }
      if(action==="services"){
        Object.entries(mapped).forEach(([key,value])=>{if(value!=="")data.set(key,value);});
        const r=await importBusinessServices(data);
        if(!r.ok){failure(r.error);return;}
        setNotice(t("imported", { count: r.data.count }));
      }else{
        data.set("kind",format);
        const r=await uploadKnowledgeFile(data);
        if(!r.ok){failure(r.error);return;}
        applySaved(r.data);setNotice(t("saveSuccess"));
      }
      setPreview(undefined);
    });
  };
  return <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 [overflow-wrap:anywhere] sm:p-5">
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <Link href="/app/knowledge" className="text-sm underline">{t("questionnaire")}</Link>
      <h1 className="font-display text-2xl">{t("title")}</h1>
      <p className="text-sm text-fg-muted">{t("intro")}</p>
      <form onSubmit={go} className="flex flex-wrap items-end gap-3">
        <Field label={t("search")} htmlFor="kb-search"><Input name="q" id="kb-search" maxLength={120} defaultValue={filters.q}/></Field>
        <Field label={t("category")} htmlFor="kb-category"><Input name="category" id="kb-category" maxLength={80} defaultValue={filters.category}/></Field>
        <Field label={t("tag")} htmlFor="kb-tag"><Input name="tag" id="kb-tag" maxLength={40} defaultValue={filters.tag}/></Field>
        <Field label={t("type")} htmlFor="kb-kind"><Select id="kb-kind" name="kind" defaultValue={filters.kind??""}><option value="">{t("all")}</option>{titles.map(kind=><option key={kind} value={kind}>{t("kind." + kind)}</option>)}</Select></Field>
        <label className="text-sm"><input name="archive" type="checkbox" value="1" defaultChecked={filters.archive==="1"}/> {t("archive")}</label>
        <Button>{t("apply")}</Button>
      </form>
      {notice&&<p role="status" className="text-sm">{notice}</p>}
      {hidden && <p className="text-sm">{t("hidden")} <Link className="underline" href="/app/knowledge/library">{t("showAll")}</Link></p>}
      {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
      <section aria-label={t("entries")} className="grid min-w-0 grid-cols-1 gap-2">
        {!rows.length&&<p className="text-sm text-fg-muted">{t("empty")}</p>}
        {rows.map(item=><article key={item.id} className="rounded-lg border border-line p-3">
          <h2 className="font-semibold">{item.title}</h2>
          <p className="text-xs text-fg-muted">{t("kind." + item.kind)} · {item.category || t("noCategory")} · {item.tags.join(", ") || t("noTags")}</p>
          <p className="text-sm" data-testid="kb-file-state">
            {item.sourceName && t("filePrefix", { name: item.sourceName }) + " · "}
            {statusText(item.status)} · {t(item.status === "ready" && item.assistantAllowed ? "allowed" : "denied")}
          </p>
          {item.status === "queued" && <div className="my-2 space-y-2">
            <p className="text-xs text-fg-muted">{t("checkHint")}</p>
            <Button type="button" loading={busy} className="h-auto min-h-10 max-w-full whitespace-normal" onClick={() => refreshFile(item.id)}>{t("check")}</Button>
          </div>}
          {item.status === "ready" && <details><summary className="cursor-pointer text-sm">{t("body")}</summary>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs">{item.body}</pre>
          </details>}
          {canEdit&&<div className="mt-2 flex flex-wrap gap-2">
            {!item.archived&&item.status==="ready"&&<Button type="button" size="sm" disabled={busy} onClick={()=>{setEditing(item);setEntry(item);setTags(item.tags.join(", "));const [from="",to=""]=(item.promotionPeriod??"").split(" — ");setPeriod({from,to});}}>{t("edit")}</Button>}
            <Button type="button" size="sm" loading={busy} onClick={()=>start(async()=>{
              if (item.status === "queued" && !window.confirm(t("confirmArchive"))) return;
              setError("");setNotice("");const r=await discardKnowledgeEntry(item.id,"archive");if(!r.ok)failure(r.error);else remove(item.id);
            })}>{item.archived?t("restore"):t("moveArchive")}</Button>
            <Button type="button" size="sm" loading={busy} onClick={()=>{if(!window.confirm(t("confirmDelete")))return;start(async()=>{setError("");setNotice("");const r=await discardKnowledgeEntry(item.id,"delete");if(!r.ok)failure(r.error);else remove(item.id);});}}>{t("delete")}</Button>
          </div>}
        </article>)}
      </section>
      <nav aria-label={t("pages")} className="flex gap-3 text-xs">
        <span>{t("pagination", { count: currentCount, page })}</span>
        {page>1&&<Link className="underline" href={`/app/knowledge/library?${new URLSearchParams({...filters,page:String(page-1)})}`}>{t("back")}</Link>}
        {next!==null&&<Link className="underline" href={`/app/knowledge/library?${new URLSearchParams({...filters,page:String(next)})}`}>{t("next")}</Link>}
      </nav>
      {canEdit&&<>
        <form onSubmit={put} className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-line p-4">
          <h2 className="font-semibold">{editing?t("editing"):t("newEntry")}</h2>
          <Field label={t("entryTitle")} htmlFor="kb-entry-title"><Input id="kb-entry-title" required maxLength={160} value={entry.title} onChange={e=>setEntry({...entry,title:e.target.value})}/></Field>
          <Field label={t("entryType")} htmlFor="kb-entry-kind"><Select id="kb-entry-kind" value={entry.kind} onChange={e=>setEntry({...entry,kind:e.target.value as KnowledgeKind})}>{titles.map(kind=><option key={kind} value={kind}>{t("kind." + kind)}</option>)}</Select></Field>
          {entry.kind==="promotion"&&<div className="flex flex-wrap gap-2">
            <Field label={t("start")} htmlFor="kb-promo-from"><Input id="kb-promo-from" type="date" value={period.from} required onChange={e=>setPeriod({...period,from:e.target.value})}/></Field>
            <Field label={t("end")} htmlFor="kb-promo-to"><Input id="kb-promo-to" type="date" min={period.from||undefined} value={period.to} required onChange={e=>setPeriod({...period,to:e.target.value})}/></Field>
          </div>}
          <Field label={t("entryCategory")} htmlFor="kb-entry-category"><Input id="kb-entry-category" maxLength={80} value={entry.category} onChange={e=>setEntry({...entry,category:e.target.value})}/></Field>
          <Field label={t("tags")} htmlFor="kb-entry-tags"><Input id="kb-entry-tags" maxLength={500} value={tags} onChange={e=>setTags(e.target.value)}/></Field>
          <Field label={t("content")} htmlFor="kb-entry-body"><Textarea id="kb-entry-body" maxLength={40000} rows={6} value={entry.body} onChange={e=>setEntry({...entry,body:e.target.value})}/></Field>
          <label className="text-sm"><input type="checkbox" checked={entry.assistantAllowed} onChange={e=>setEntry({...entry,assistantAllowed:e.target.checked})}/> {t("allow")}</label>
          <div className="flex flex-wrap gap-2"><Button variant="primary" loading={busy}>{t("saveEntry")}</Button>{editing&&<Button type="button" onClick={()=>{setEditing(null);setEntry(blank);setTags("");setPeriod({from:"",to:""});}}>{t("cancel")}</Button>}</div>
        </form>
        <section className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-line p-4">
          <h2 className="font-semibold">{t("files")}</h2>
          <Field label={t("selectFile")} htmlFor="kb-file">
            <Input ref={fileInput} type="file" id="kb-file" className="min-w-0 max-w-full" accept={fileTypes} disabled={busy} onChange={e=>{
              requestId.current = null; setFile(e.target.files?.[0]); setPreview(undefined);
              setMapped({name:"",price:"",duration:""}); setError(""); setNotice(""); setHidden(false);
            }}/>
          </Field>
          <Field label={t("fileKind")} htmlFor="kb-file-kind">
            <Select id="kb-file-kind" value={format} disabled={busy} onChange={e=>{
              requestId.current = null; setFormat(e.target.value as typeof format);
            }}><option value="document">{t("kind.document")}</option><option value="dialogue">{t("kind.dialogue")}</option></Select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!file} loading={busy} className="h-auto min-h-11 max-w-full whitespace-normal" onClick={()=>doFile("preview")}>{t("preview")}</Button>
            <Button type="button" disabled={!file} loading={busy} className="h-auto min-h-11 max-w-full whitespace-normal" onClick={()=>doFile("background")}>{t("background")}</Button>
          </div>
          <p className="text-sm text-fg-muted">{t("backgroundHint")}</p>
          {preview&&<>
            <p className="text-sm">{t("status.ready")} · {preview.name}</p>
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded border border-line p-2 text-xs">{preview.text}</pre>
            <Button type="button" loading={busy} className="h-auto min-h-11 max-w-full whitespace-normal" onClick={()=>doFile("save")}>{t("saveDocument")}</Button>
            {!!preview.rows.length&&<div className="flex flex-wrap items-end gap-2">
              {(["name","price","duration"] as const).map(key=><Field key={key} label={{name:t("serviceTitle"),price:t("servicePrice"),duration:t("serviceDuration")}[key]} htmlFor={`map-${key}`}><Select id={`map-${key}`} value={mapped[key]} onChange={e=>setMapped({...mapped,[key]:e.target.value})}><option value="">{t("unselected")}</option>{preview.rows[0]?.map((value,i)=><option key={i} value={i}>{value||t("column", { index: i + 1 })}</option>)}</Select></Field>)}
              <Button type="button" loading={busy} disabled={!mapped.name||!mapped.price} onClick={()=>doFile("services")}>{t("import")}</Button>
            </div>}
          </>}
        </section>
        <BackgroundServiceImport scope={companyId + ":" + memberId} />
      </>}
      <section><h2 className="font-semibold">{t("history")}</h2><ul className="text-xs">{history.map(item=><li key={item.id} className="border-b border-line py-2"><time dateTime={item.createdAt}>{dates.dateTime(new Date(item.createdAt), { dateStyle: "short", timeStyle: "short" })}</time> · {item.actor} · {item.action}</li>)}</ul></section>
    </div>
  </div>;
}

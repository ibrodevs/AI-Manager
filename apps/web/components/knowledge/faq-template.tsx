"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Textarea, toast } from "@all/ui";
import type { Faq } from "@all/types";
import { upsertFaq } from "@/lib/actions";

const common = [
  "Как к вам добраться?", "Где находится вход?", "Есть ли парковка?", "Какие у вас часы работы?", "Работаете ли в праздники?",
  "Как записаться?", "Можно ли прийти без записи?", "Как перенести визит?", "Как отменить запись?", "За сколько нужно записаться?",
  "Что делать, если опаздываю?", "Что взять с собой?", "Какие способы оплаты принимаете?", "Нужна ли предоплата?", "Как получить чек?",
  "Работаете ли с юридическими лицами?", "Можно ли получить счёт заранее?", "Есть ли возврат?", "Как связаться с сотрудником?",
  "Как оставить жалобу?", "Как узнать текущие цены?", "Есть ли акции?", "Как работает программа лояльности?", "Можно ли выбрать филиал?",
  "Можно ли задать вопрос по телефону?", "Можете ли вы заранее подтвердить время?", "Есть ли зона ожидания?", "На каких языках можно общаться?",
  "Можно ли прийти с сопровождающим?", "Куда обращаться после посещения?",
];
const clinic=["Как выбрать направление для записи?","Где получить справку?","Принимаете ли вы по полису?","Как уточнить кабинет?"];
const extras:Record<string,string[]> = {
  autoservice:["Можно со своими запчастями?","С какими марками вы работаете?","Сколько длится ТО?","Можно ли вызвать эвакуатор?"],
  salon:["Как выбрать уровень мастера?","Какие бренды материалов вы используете?","Принимаете ли вы детей?","Как узнать правила подготовки?"],
  dental:clinic,clinic,polyclinic:["Когда открываются талоны?","Как узнать свой участок?","Как вызвать врача на дом?","Что взять для прикрепления?"],
  service:["Какие районы входят в зону выезда?","Сколько стоит выезд?","Возможен ли срочный выезд?","Какая гарантия на работы?"],
};
export function FaqTemplate({sphere,faq,skipped,canEdit,onSkip}:{sphere:string;faq:Faq[];skipped:unknown;canEdit:boolean;onSkip:(v:string[])=>void}) {
  const router=useRouter();
  const omitted=Array.isArray(skipped)?skipped.filter((x):x is string=>typeof x==="string"):[];
  const [question,setQuestion]=useState("");
  const [short,setShort]=useState("");const [long,setLong]=useState("");
  const [busy,start]=useTransition();
  const questions=[...(extras[sphere]??[]),...common];
  return <details className="rounded border border-line p-3">
    <summary>Шаблон вопросов сферы ({questions.length})</summary>
    <p className="my-2 text-xs text-fg-muted">Шаблон без готовых бизнес-ответов. Опубликованный минимум: десять разных вопросов с ответами.</p>
    {question&&<form className="my-3 flex flex-col gap-2" onSubmit={e=>{e.preventDefault();start(async()=>{
      const existing=faq.find(item=>item.question===question);
      const r=await upsertFaq([{id:existing?.id,question,shortAnswer:short,longAnswer:long,active:true,synonyms:[]}]);
      if(!r.ok){toast.error(r.error);return;}if(omitted.includes(question))onSkip(omitted.filter(x=>x!==question));
      setQuestion("");router.refresh();
    });}}>
      <h3 className="text-sm font-medium">{question}</h3>
      <Field label="Короткий ответ" htmlFor="template-short"><Textarea id="template-short" required maxLength={2000} value={short} onChange={e=>setShort(e.target.value)}/></Field>
      <Field label="Подробный ответ" htmlFor="template-long"><Textarea id="template-long" maxLength={5000} value={long} onChange={e=>setLong(e.target.value)}/></Field>
      <Button loading={busy} className="self-start">Сохранить ответ</Button>
    </form>}
    <ul className="divide-y divide-line">{questions.map(q=>{
      const current=faq.find(item=>item.question===q&&item.active);
      const skip=omitted.includes(q);
      return <li key={q} className="flex flex-wrap items-center gap-2 py-2 text-xs"><span>{q}</span>{current?<span>Отвечен</span>:skip?<span>Не применимо</span>:null}
        {canEdit&&<><Button size="sm" type="button" onClick={()=>{setQuestion(q);setShort(current?.shortAnswer??"");setLong(current?.longAnswer??"");}}>{current?"Изменить ответ":"Ответить"}</Button>
          {!current&&<Button size="sm" type="button" onClick={()=>onSkip(skip?omitted.filter(x=>x!==q):[...omitted,q])}>{skip?"Вернуть":"Не применимо"}</Button>}</>}
      </li>;
    })}</ul>
  </details>;
}

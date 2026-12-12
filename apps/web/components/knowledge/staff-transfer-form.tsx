"use client";

import { useState,useTransition } from "react";
import { Button, Field, Input } from "@all/ui";
import type { StaffMember } from "@all/types";
import { saveStaffTransfer } from "@/lib/knowledge-business-actions";
import type { StaffTransfer } from "@/lib/knowledge-business-types";
import { HoursEditor } from "./field-editor";

export function StaffTransferForm({staff,initial,canEdit}:{staff:StaffMember[];initial:Record<string,StaffTransfer>;canEdit:boolean}) {
  const [values,setValues]=useState(initial);
  return <section className="flex flex-col gap-3 rounded border border-line p-3">
    <h3 className="font-semibold">Переадресация сотрудникам</h3>
    <p className="text-xs text-fg-muted">Отдельный номер и часы в часовом поясе компании. Рабочий график сотрудника не подставляется. Это настройки для опубликованной базы, не подключение телефонии.</p>
    {!staff.length&&<p className="text-xs">Добавьте сотрудника в таблице выше.</p>}
    {staff.map(person=><details key={person.id} className="rounded border border-line p-2"><summary className="text-sm">{person.name} · {values[person.id]?.enabled?"разрешена":"выключена"}</summary>
      <TransferFields key={person.id} staffId={person.id} initial={values[person.id]??{enabled:false}} canEdit={canEdit} onSaved={value=>setValues(previous=>({...previous,[person.id]:value}))}/>
    </details>)}
  </section>;
}

function TransferFields({staffId,initial,canEdit,onSaved}:{staffId:string;initial:StaffTransfer;canEdit:boolean;onSaved:(value:StaffTransfer)=>void}) {
  const [value,setValue]=useState(initial);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [pending,start]=useTransition();
  return <form className="mt-2 flex flex-col gap-2" onSubmit={event=>{event.preventDefault();start(async()=>{
    setError("");setNotice("");
    const result=await saveStaffTransfer(staffId,value);
    if(!result.ok){setError(result.error);return;}
    setValue(result.data);onSaved(result.data);setNotice("Переадресация сохранена в черновике.");
  });}}>
    <label className="text-xs"><input type="checkbox" checked={value.enabled} disabled={!canEdit} onChange={event=>setValue({...value,enabled:event.target.checked})}/> Разрешить перевод звонков</label>
    {value.enabled&&<>
      <Field label="Номер для переадресации" htmlFor={`transfer-phone-${staffId}`}><Input id={`transfer-phone-${staffId}`} type="tel" placeholder="+996 …" required maxLength={32} value={value.phone??""} disabled={!canEdit} onChange={event=>setValue({...value,phone:event.target.value})}/></Field>
      <HoursEditor id={`transfer-hours-${staffId}`} value={value.hours??{}} onChange={hours=>setValue({...value,hours:hours as StaffTransfer["hours"]})} disabled={!canEdit}/>
    </>}
    {canEdit&&<Button className="self-start" loading={pending}>Сохранить переадресацию</Button>}
    {error&&<p role="alert" className="text-xs text-danger">{error}</p>}
    {notice&&<p role="status" className="text-xs">{notice}</p>}
  </form>;
}

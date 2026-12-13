"use server";
import { djangoFetch, DjangoError } from "@/lib/django";
import { isDjango } from "@/lib/env";
import type { Entry, EntryInput, Preview, Compare, StaffTransfer } from "./knowledge-business-types";

async function run<T>(path:string, method="GET", data?:unknown):Promise<{ok:true;data:T}|{ok:false;error:string}> {
  if (!isDjango) return {ok:false,error:"Функция доступна только в Django."};
  try {
    return {ok:true,data:await djangoFetch<T>(`/business/knowledge/${path}`,{
      method, body:data instanceof FormData ? data : data === undefined ? undefined : JSON.stringify(data)
    })};
  } catch (error) {return {ok:false,error:error instanceof DjangoError ? error.message : "Не удалось выполнить операцию."};}
}
const idOk=(id:string) => /^[a-f0-9-]{36}$/.test(id);
export async function putKnowledgeEntry(data:EntryInput,id?:string) {
  if(id && !idOk(id)) return {ok:false as const,error:"Неверная запись."};
  return run<Entry>(id?`entries/${id}/`:"entries/",id?"PATCH":"POST",data);
}
export async function discardKnowledgeEntry(id:string,mode:"archive"|"delete") {
  if(!idOk(id)) return {ok:false as const,error:"Неверная запись."};
  return run<void>(mode==="archive"?`entries/${id}/archive/`:`entries/${id}/`,mode==="archive"?"POST":"DELETE");
}
export async function previewKnowledgeFile(data:FormData) { return run<Preview>("documents/preview/","POST",data); }
export async function uploadKnowledgeFile(data:FormData) { return run<Entry>("documents/upload/","POST",data); }
export async function importBusinessServices(data:FormData) { return run<{count:number}>("services/import/","POST",data); }
export async function getQuestionnaireExport() { return run<object>("questionnaire/"); }
export async function importQuestionnaire(data:unknown) { return run<{notApplicable:Record<string,string>}>("questionnaire/","POST",data); }
export async function setKnowledgeApplicability(field:string,notApplicable:boolean,reason:string) { return run<{notApplicable:Record<string,string>}>("questionnaire/applicability/","POST",{field,notApplicable,reason}); }
export async function compareKnowledge(version:number) {
  if(!Number.isSafeInteger(version)||version<1) return {ok:false as const,error:"Неверная версия."};
  return run<Compare>(`compare/${version}/`);
}

export async function saveStaffTransfer(staffId:string,value:StaffTransfer) {
  if(!idOk(staffId)) return {ok:false as const,error:"Неверный сотрудник."};
  return run<StaffTransfer>(`staff/${staffId}/transfer/`,"PUT",value);
}

"use server";

import { DjangoError, djangoFetch } from "@/lib/django";
import type { PhoneDetails, PhoneFilters, PhoneList, PhonePolicyList, PhoneRow } from "@/components/communications/phone-types";

const base="/communications/phone";
const valid=(s:string)=>{if(!/^[0-9a-f-]{36}$/i.test(s)) throw new Error("Некорректный звонок.");return s};
async function result<T>(f:()=>Promise<T>) {
  try{return {ok:true as const,data:await f()}}
  catch(e){return {ok:false as const,error:e instanceof DjangoError?e.message:"Не удалось выполнить действие со звонком."}}
}
function write(method:string,data:object={}){return{method,body:JSON.stringify(data)};}
// Share the applied selection, but never paginate the file or forward unrelated parameters.
function journalFilters(filters: PhoneFilters) {
  const params=new URLSearchParams();
  for(const key of ["search","direction","disposition","branchId"] as const){
    const value=filters[key];
    if(value)params.set(key,value);
  }
  return params;
}
export async function phoneJournal(q:PhoneFilters & {offset?:number}={}){
  return result(()=>{
    const params=journalFilters(q);
    params.set("limit","25");
    if(q.offset)params.set("offset",String(q.offset));
    return djangoFetch<PhoneList>(base+"/calls/?"+params);
  });
}
export async function phoneDetails(id:string){return result(()=>djangoFetch<PhoneDetails>(base+"/calls/"+valid(id)+"/"));}
export async function updatePhone(id:string,value:{assigneeId?:number|null;tags?:string[];rating?:PhoneRow["rating"];ratingReason?:string}){
  return result(()=>djangoFetch<PhoneDetails>(base+"/calls/"+valid(id)+"/",write("PATCH",value)));
}
export async function notePhone(id:string,text:string){
  return result(()=>djangoFetch<{id:string}>(base+"/calls/"+valid(id)+"/notes/",write("POST",{text})));
}
export async function callbackPhone(id:string){
  return result(()=>djangoFetch<{state:string;leadId:string|null}>(base+"/calls/"+valid(id)+"/callback/",write("POST")));
}
export async function phonePolicies(){return result(()=>djangoFetch<PhonePolicyList>(base+"/policies/"));}
export async function savePhonePolicy(id:string,data:{pool:string;mode:string;operatorId?:number|null;maxQueue:number;assetRef:string}){
  return result(()=>djangoFetch<{configured:boolean;externalVerified:boolean}>(base+"/policies/"+valid(id)+"/",write("PUT",data)));
}
export async function exportPhone(filters:PhoneFilters){
  return result(()=>{
    const query=journalFilters(filters).toString();
    return djangoFetch<{records:PhoneRow[];maxRecords:number}>(base+"/calls/export/"+(query?"?"+query:""));
  });
}

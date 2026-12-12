"use server";
import { DjangoError } from "./django";
import { supportFetch,supportId,supportSearch,supportSide } from "./support";
import type { SupportCase,SupportDetail,SupportFilters,SupportMessage,SupportPage,SupportSide } from "./support-types";

async function result<T>(action:()=>Promise<T>){
  try{return {ok:true as const,data:await action()};}
  catch(e){return {ok:false as const,status:e instanceof DjangoError?e.status:500,error:e instanceof DjangoError?e.message:"Не удалось выполнить действие."};}
}
export async function supportList(side:SupportSide,q:SupportFilters){
  return result(()=>supportFetch<SupportPage>(`${supportSide(side)}/?${supportSearch(q)}`,side));
}
export async function supportDetail(side:SupportSide,id:string,reason?:string,before?:string){
  return result(()=>supportFetch<SupportDetail>(
      `${supportSide(side)}/${supportId(id)}/${before?"?before="+supportId(before):""}`,side,{reason}));
}
export async function supportOpen(data:FormData){
  return result(()=>supportFetch<SupportCase>("client/","client",{method:"POST",body:data}));
}
export async function supportReply(side:SupportSide,id:string,data:FormData,reason?:string){
  return result(()=>supportFetch<SupportMessage>(`${supportSide(side)}/${supportId(id)}/reply/`,side,{method:"POST",body:data,reason}));
}
export async function supportAction(side:SupportSide,id:string,data:Record<string,unknown>,reason?:string){
  return result(()=>supportFetch<SupportCase>(`${supportSide(side)}/${supportId(id)}/action/`,side,{method:"POST",body:data,reason}));
}

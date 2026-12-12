"use server";
import { djangoFetch, DjangoError } from "./django";

const family = "/communications/sync/";
type Verb = "GET" | "PUT" | "POST" | "DELETE";
type Part = "detail" | "sources" | "map" | "unmap" | "review" | "attempt";
export async function syncAction(key: string, op: Part, method: Verb, body?: Record<string, unknown>, id?: string) {
  if(!/^(google_calendar|google_sheets|bitrix24|amocrm|altegio|medical|webhook|external_rest)$/.test(key) || (id && !/^[0-9a-f-]{36}$/.test(id))) return {ok:false as const,error:"Недопустимая система."};
  const suffix = {detail:"",sources:"sources/",map:"mappings/",unmap:`mappings/${id}/`,review:`mappings/${id}/review/`,attempt:"attempts/"}[op];
  const permitted={detail:["GET","PUT","DELETE"],sources:["GET"],map:["POST"],unmap:["DELETE"],review:["POST"],attempt:["POST"]};
  if(!permitted[op]?.includes(method)) return {ok:false as const,error:"Недопустимое действие."};
  try {return {ok:true as const,data:await djangoFetch<unknown>(family+key+"/"+suffix,{method,passDetail:true,...(body?{body:JSON.stringify(body)}:{})})};}
  catch(e) {return {ok:false as const,error:e instanceof DjangoError?e.message:"Не удалось подтвердить действие."};}
}

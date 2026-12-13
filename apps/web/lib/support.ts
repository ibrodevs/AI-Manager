import "server-only";
import { djangoFetch, DjangoError } from "./django";
import { supportUUID, type SupportFilters, type SupportSide } from "./support-types";
export function supportId(id:string){
  if(!supportUUID(id))throw new DjangoError("Недопустимый идентификатор обращения.",400);
  return id;
}
export function supportSide(side:SupportSide){
  if(side!=="client"&&side!=="internal")throw new DjangoError("Недоступный раздел.",404);
  return side;
}
export function supportSearch(q:SupportFilters){
  const res=new URLSearchParams();
  for(const k of ["search","status","category","priority","offset"] as const){
    const v=q[k];if(typeof v==="string"&&v.trim())res.set(k,v.trim().slice(0,100));
  }
  res.set("limit","25");
  return res;
}
export function supportFetch<T>(path:string,side?:SupportSide,config?:{method?:string;body?:FormData|Record<string,unknown>;reason?:string}){
  const body=config?.body;
  return djangoFetch<T>(`/platform-management/support/${path}`,{
    method:config?.method, passDetail:true, companyId:side==="internal"?null:undefined,
    headers:config?.reason?{"X-Support-Reason":encodeURIComponent(config.reason.slice(0,150))}:undefined,
    body:body instanceof FormData?body:body?JSON.stringify(body):undefined,
  });
}

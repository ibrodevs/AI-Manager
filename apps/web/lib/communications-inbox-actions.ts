"use server";
import { djangoFetch, DjangoError } from "./django";
import { isInboxId, type InboxAction, type InboxMessage } from "./communications-inbox-types";

function id(v:string){if(!isInboxId(v))throw new DjangoError("Некорректный диалог.",400);return v;}
async function run<T>(f:()=>Promise<T>){
  try{return {ok:true as const,data:await f()};}catch(e){return {ok:false as const,error:e instanceof DjangoError?e.message:"Не удалось выполнить действие."};}
}
export async function inboxReply(thread:string,data:FormData){
  return run(()=>djangoFetch<InboxMessage>(`/communications/inbox/${id(thread)}/reply/`,{method:"POST",body:data,passDetail:true}));
}
export async function inboxAction(thread:string,action:InboxAction,assigneeId?:string){
  return run(()=>djangoFetch<{id:string;state:string;assigneeId:string|null}>(`/communications/inbox/${id(thread)}/action/`,{
    method:"POST",body:JSON.stringify({action,...(assigneeId?{assigneeId}:{})}),passDetail:true,
  }));
}
export async function inboxLead(thread:string,title:string){
  return run(()=>djangoFetch<{id:string;number:number}>(`/communications/inbox/${id(thread)}/lead/`,{
    method:"POST",body:JSON.stringify({title}),passDetail:true,
  }));
}
export async function inboxMarkRead(thread:string,through:string){
  return run(()=>djangoFetch<void>(`/communications/inbox/${id(thread)}/read/`,{
    method:"POST",body:JSON.stringify({through:id(through)}),
  }));
}

import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django";
import { env, isDjango } from "@/lib/env";
import { isInboxId } from "@/lib/communications-inbox-types";

export async function GET(request:Request,{params}:{params:Promise<{rest?:string[]}>}){
  if(!isDjango)return new Response(null,{status:404});
  const tail=(await params).rest||[];
  const isFile=tail.length===3&&isInboxId(tail[0])&&tail[1]==="files"&&isInboxId(tail[2]);
  const permitted=tail.length===0||tail.length===1&&(tail[0]==="assignees"||isInboxId(tail[0]))||isFile;
  if(!permitted)return new Response(null,{status:404});
  const jar=await cookies();
  const authorization=jar.get(DJANGO_COOKIE)?.value;
  if(!authorization)return new Response(null,{status:401});
  const company=jar.get("company")?.value;
  const args=new URL(request.url).searchParams;
  const query=new URLSearchParams();
  for(const key of ["search","channel","scope","status","assigneeId","unread","limit","offset","before"]){
    const v=args.get(key);if(v)query.set(key,v.slice(0,100));
  }
  const url=`${env.DJANGO_API_URL}/communications/inbox/${tail.join("/")}${tail.length?"/":""}${query.size?"?"+query:""}`;
  try{
    const upstream=await fetch(url,{headers:{Authorization:`Bearer ${authorization}`,...(company?{"X-Company-ID":company}:{})},
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
    const headers:Record<string,string>={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
      "Cross-Origin-Resource-Policy":"same-origin"};
    if(isFile&&upstream.ok){
      headers["Content-Type"]="application/octet-stream";
      headers["Content-Disposition"]=upstream.headers.get("Content-Disposition")||"attachment";
    }else{headers["Content-Type"]="application/json";}
    return new Response(upstream.body,{status:upstream.status,headers});
  }catch{return Response.json({detail:"Сервер временно недоступен."},{status:503,headers:{"Cache-Control":"no-store"}});}
}

import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django-session-cookies";
import { env,isDjango } from "@/lib/env";
import { supportUUID } from "@/lib/support-types";

export async function GET(request:Request,{params}:{params:Promise<{mode:string;ticketId:string;fileId:string}>}){
  if(!isDjango)return new Response(null,{status:404});
  const {mode,ticketId,fileId}=await params;
  if((mode!=="internal"&&mode!=="client")||!supportUUID(ticketId)||!supportUUID(fileId))return new Response(null,{status:404});
  const jar=await cookies();const token=jar.get(DJANGO_COOKIE)?.value;
  if(!token)return new Response(null,{status:401});
  const company=mode==="client"?jar.get("company")?.value:undefined;
  const reason=mode==="internal"?request.headers.get("X-Support-Reason"):null;
  if(reason&&reason.length>1600)return new Response(null,{status:400});
  try{
    const upstream=await fetch(`${env.DJANGO_API_URL}/platform-management/support/${mode}/${ticketId}/files/${fileId}/`,{
      headers:{Authorization:`Bearer ${token}`,...(company?{"X-Company-ID":company}:{}),...(reason?{"X-Support-Reason":reason}:{})},
      redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),
    });
    if(!upstream.ok)return new Response(null,{status:upstream.status});
    const mime=upstream.headers.get("content-type")?.split(";")[0];
    if(mime!=="application/octet-stream")return new Response(null,{status:502});
    return new Response(upstream.body,{headers:{"Content-Type":mime,
      "Content-Disposition":upstream.headers.get("Content-Disposition")||"attachment","Cache-Control":"private, no-store",
      "Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox",
    }});
  }catch{return new Response(null,{status:503});}
}

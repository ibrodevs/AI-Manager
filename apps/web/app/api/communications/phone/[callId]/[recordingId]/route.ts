import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django-session-cookies";
import { env } from "@/lib/env";

export async function GET(request:Request,{params}:{params:Promise<{callId:string;recordingId:string}>}){
  const {callId,recordingId}=await params;
  const uuid=/^[0-9a-f-]{36}$/i;
  const store=await cookies(),token=store.get(DJANGO_COOKIE)?.value,company=store.get("company")?.value;
  if(!uuid.test(callId)||!uuid.test(recordingId)||!token)return new Response(null,{status:404});
  const query=new URL(request.url).searchParams.get("download")==="1"?"?download=1":"";
  try{
    const source=await fetch(env.DJANGO_API_URL+"/communications/phone/calls/"+callId+"/recordings/"+recordingId+"/"+query,{
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10_000),
      headers:{Authorization:"Bearer "+token,...(company?{"X-Company-ID":company}:{})}});
    if(!source.ok)return new Response(null,{status:source.status===403?403:404,headers:{"Cache-Control":"private, no-store"}});
    if(source.headers.get("Content-Type")?.split(";")[0]!=="audio/wav")return new Response(null,{status:404});
    return new Response(source.body,{headers:{"Content-Type":"audio/wav","Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff",
      "Cross-Origin-Resource-Policy":"same-origin","Content-Disposition":(query?"attachment":"inline")+'; filename="call.wav"'}});
  }catch{return new Response(null,{status:503,headers:{"Cache-Control":"private, no-store"}});}
}

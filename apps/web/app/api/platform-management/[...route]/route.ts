import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django-session-cookies";
import { env, isDjango } from "@/lib/env";
import { incidentRoute } from "@/lib/platform-incidents";
const modules=new Set(["moderation","control","plans","analytics","marketing","support","incidents"]);
const safe=/^(?:[a-z][a-z0-9_-]{0,44}|[0-9]{1,14}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
type Args={params:Promise<{route:string[]}>};
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const reject=(status:number,detail:string)=>Response.json({detail},{status,headers});
const MAX=2*1024*1024;
async function proxy(request:Request, {params}:Args) {
  const path=(await params).route;
  if(!isDjango||path.length<1||path.length>7||!modules.has(path[0]!)||!path.every(v=>safe.test(v)))return reject(404,"Раздел не найден.");
  const url=new URL(request.url),method=request.method;
  const journal = path[0] === "incidents";
  const settings = path[0] === "control" && path[1] === "settings";
  if (settings && (path.length !== 2 || !["GET", "PATCH"].includes(method) || url.search)) {
    return reject(404, "Раздел не найден.");
  }
  if (journal && !incidentRoute(method, path)) return reject(404, "Раздел не найден.");
  if(method!=="GET"){
    const origin=request.headers.get("origin");
    const expected=process.env.PUBLIC_APP_ORIGIN||url.origin;
    if(!origin||origin!==expected||!["same-origin","none",null].includes(request.headers.get("sec-fetch-site")))return reject(403,"Отправьте форму с сайта сервиса.");
  }
  if (path[0] === "analytics" && path[1] === "exports") {
    const { analyticsReportProxy } = await import("@/lib/analytics-report-proxy");
    return analyticsReportProxy(request, path.slice(2));
  }
  const publicRoute=path.join("/")==="marketing/intake"||path.join("/")==="plans/catalog";
  const jar=await cookies();const token=jar.get(DJANGO_COOKIE)?.value;
  if(!publicRoute&&!token)return reject(401,"Войдите снова.");
  const limit=(journal||settings)?2048:path[0]==="control"?64*1024:MAX;
  const out=new Headers();if(!publicRoute&&token)out.set("Authorization","Bearer "+token);
  const cid=jar.get("company")?.value;if(!publicRoute&&!journal&&path[0]!=="control"&&cid&&safe.test(cid))out.set("X-Company-ID",cid);
  let body:Uint8Array<ArrayBuffer>|undefined;
  if(method!=="GET"){
    const mime=request.headers.get("content-type")||"";
    if ((journal || settings) && !/^application\/json(?:\s*;|$)/i.test(mime)) return reject(415, "Ожидается JSON.");
    if(!/^application\/json(?:\s*;|$)/i.test(mime)&&!/^multipart\/form-data;\s*boundary=[A-Za-z0-9'()+_,.\/:=?-]{1,100}$/i.test(mime))
      return reject(415,"Ожидается JSON или форма с файлом.");
    if(Number(request.headers.get("content-length")||0)>limit)return reject(413,"Слишком большой запрос.");
    const reader=request.body?.getReader();if(!reader)return reject(400,"Пустой запрос.");
    const chunks:Uint8Array[]=[];let n=0;
    try{for(;;){const part=await reader.read();if(part.done)break;n+=part.value.length;if(n>limit){await reader.cancel();return reject(413,"Слишком большой запрос.");}chunks.push(part.value);}}
    catch{return reject(400,"Не удалось прочитать запрос.");}
    body=new Uint8Array(n);let offset=0;for(const b of chunks){body.set(b,offset);offset+=b.length;}out.set("Content-Type",mime);
  }
  const query=new URLSearchParams();let size=0;for(const [k,v] of url.searchParams){if(++size>20||!/^\w{1,35}$/.test(k)||v.length>230)return reject(400,"Некорректный фильтр.");query.append(k,v);}
  try{
    const upstream=await fetch(env.DJANGO_API_URL+"/platform-management/"+path.join("/")+"/"+(query.size?"?"+query:""),{method,headers:out,body,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
    const responseHeaders=new Headers(headers);const fmt=upstream.headers.get("content-type")||"application/json";
    if(upstream.ok&&path[0]==="analytics"&&path[1]==="export"){
      responseHeaders.set("Content-Type",fmt);
      responseHeaders.set("Content-Disposition",upstream.headers.get("Content-Disposition")||"attachment");
    }else if(upstream.ok&&path[0]==="support"&&path.includes("files")) {
      responseHeaders.set("Content-Type","application/octet-stream");responseHeaders.set("Content-Disposition",upstream.headers.get("Content-Disposition")||"attachment");
    }else{
      if(!fmt.toLowerCase().includes("json")&&upstream.status!==204)return reject(upstream.ok?502:upstream.status,"Сервис временно недоступен.");
      responseHeaders.set("Content-Type","application/json; charset=utf-8");
    }
    return new Response(upstream.body,{status:upstream.status,headers:responseHeaders});
  }catch{return reject(503,"Сервис временно недоступен.");}
}
export const GET=proxy, POST=proxy, PUT=proxy, PATCH=proxy, DELETE=proxy;

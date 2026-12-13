import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { DJANGO_COOKIE } from "@/lib/django";
import { env, isDjango } from "@/lib/env";
import { analyticsSearch } from "@/lib/platform5-analytics";

const MIME = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

export async function GET(request: Request) {
  if (!isDjango) return new Response(null, { status: 404 });
  const current = await getSession();
  if (!current) return new Response(null, { status: 401 });
  if (!["owner", "admin"].includes(current.member.role)) return new Response(null, { status: 403 });
  const token=(await cookies()).get(DJANGO_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });
  const url = new URL(request.url);
  const format=url.searchParams.get("fileType");
  if (format!=="csv"&&format!=="xlsx") return new Response(null,{status:400});
  const params=analyticsSearch(url.searchParams);
  params.set("fileType",format);
  try {
    const upstream=await fetch(`${env.DJANGO_API_URL}/platform-management/analytics/export/?${params}`,{
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30_000),
      headers:{Authorization:`Bearer ${token}`,"X-Company-ID":current.companyId},
    });
    if (!upstream.ok) {
      const body = await upstream.json().catch(()=>({}));
      return Response.json({
        detail:upstream.status<500&&typeof body.detail==="string" ? body.detail : "Не удалось сформировать отчёт.",
      }, {status:upstream.status,headers:{"Cache-Control":"private, no-store"}});
    }
    if (upstream.headers.get("Content-Type")?.split(";")[0] !== MIME[format]) return new Response(null,{status:502});
    return new Response(upstream.body,{headers:{
      "Content-Type":format==="csv" ? `${MIME.csv}; charset=utf-8` : MIME.xlsx,
      "Content-Disposition":`attachment; filename="all-manager-analytics.${format}"`,
      "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'none'; sandbox",
    }});
  } catch { return new Response("Не удалось сформировать отчёт.", {status:503,headers:{"Cache-Control":"no-store"}}); }
}

import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django";
import { env, isDjango } from "@/lib/env";

export async function GET(request: Request) {
  if (!isDjango) return new Response(null, { status: 404 });
  const jar = await cookies();
  const access = jar.get(DJANGO_COOKIE)?.value;
  if (!access) return new Response(null, { status: 401 });
  const tenant = new URL(request.url).searchParams.get("company");
  if (!tenant || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(tenant)) return new Response(null, { status: 404 });
  const headers = new Headers({ Authorization: `Bearer ${access}` });
  if (tenant) headers.set("X-Company-ID", tenant);
  let response: Response;
  try {
    response = await fetch(`${env.DJANGO_API_URL}/org/company/logo/`, { headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });
  } catch {
    return new Response(null, { status: 503 });
  }
  if (!response.ok) return new Response(null, { status: response.status });
  const type = response.headers.get("content-type")?.split(";")[0];
  if (!type || !["image/png", "image/jpeg"].includes(type)) return new Response(null, { status: 502 });
  return new Response(response.body, { headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" } });
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DJANGO_COOKIE } from "@/lib/django-session-cookies";
import { cookieLifetime, demonstrationRoute, demoToken } from "@/lib/demonstration-routes";
import { env, isDjango } from "@/lib/env";

type Args = { params: Promise<{ route: string[] }> };
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};
const DEFAULT_LIMIT = 12 * 1024;
const TEMPLATE_LIMIT = 96 * 1024;
const unavailable = "Демонстрационный сервис временно недоступен.";
const fail = (status: number, detail: string, code?: string) => NextResponse.json({ detail, code }, { status, headers });

async function proxy(request: Request, args: Args) {
  const path = (await args.params).route;
  const mode = demonstrationRoute(request.method, path);
  if (!isDjango || !mode) return fail(404, "Раздел не найден.");
  const url = new URL(request.url);
  const configured = process.env.PUBLIC_APP_ORIGIN || url.origin;
  let origin: URL;
  try {
    origin = new URL(configured);
    if (origin.origin !== configured) return fail(503, unavailable);
  } catch { return fail(503, unavailable); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (origin.protocol !== "https:" && !local) return fail(503, unavailable);
  // Cookies are Secure on any HTTPS installation and can only be scoped to this host.
  const secure = origin.protocol === "https:";
  const cookie = secure ? "__Host-all_demo_session" : "all_demo_session";
  const cookieOptions = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
  const method = request.method;
  const max = method === "PATCH" && mode === "platform" ? TEMPLATE_LIMIT : DEFAULT_LIMIT;
  const site = request.headers.get("sec-fetch-site");
  if (url.search || (site && site !== "same-origin" && site !== "none"))
    return fail(403, "Откройте демонстрацию с сайта сервиса.");
  if (method !== "GET" && request.headers.get("origin") !== configured)
    return fail(403, "Отправьте форму с сайта сервиса.");

  const store = await cookies();
  const outgoing = new Headers({ Accept: "application/json" });
  const demo = store.get(cookie)?.value;
  if (mode === "session" || (method === "POST" && path[0] === "sessions")) {
    if (demo && demoToken.test(demo)) outgoing.set("X-Demo-Token", demo);
    else if (mode === "session") return fail(404, "Активная демосессия не найдена.", "demo_session_unavailable");
  }
  if (mode === "platform" || mode === "tenant") {
    const bearer = store.get(DJANGO_COOKIE)?.value;
    if (!bearer || !/^[A-Za-z0-9_-]{32,256}$/.test(bearer)) return fail(401, "Войдите снова.");
    outgoing.set("Authorization", "Bearer " + bearer);
  }
  if (mode === "tenant") {
    const company = store.get("company")?.value;
    if (!company || !/^(?:[1-9][0-9]{0,14}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(company))
      return fail(409, "Выберите компанию для переноса.");
    outgoing.set("X-Company-ID", company);
  }

  let body: string | undefined;
  let upstreamMethod = method;
  if (method !== "GET") {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) return fail(415, "Ожидается JSON.");
    if (Number(request.headers.get("content-length") || 0) > max) return fail(413, "Запрос слишком большой.");
    const stream = request.body?.getReader();
    if (!stream) return fail(400, "Пустой запрос.");
    try {
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let size = 0;
      body = "";
      for (;;) {
        const chunk = await stream.read();
        if (chunk.done) break;
        size += chunk.value.length;
        if (size > max) { await stream.cancel().catch(() => {}); return fail(413, "Запрос слишком большой."); }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
      const parsed: unknown = JSON.parse(body);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail(400, "Ожидается объект JSON.");
      if (mode === "shared") {
        const { resultToken } = parsed as Record<string, unknown>;
        if (Object.keys(parsed).length !== 1 || typeof resultToken !== "string" || !demoToken.test(resultToken))
          return fail(404, "Ссылка недоступна или истекла.");
        outgoing.set("X-Demo-Result-Token", resultToken);
        upstreamMethod = "GET";
        body = undefined;
      }
    } catch { return fail(400, "Некорректный запрос."); }
    if (mode !== "shared") outgoing.set("Content-Type", "application/json");
  }

  try {
    const upstream = await fetch(env.DJANGO_API_URL.replace(/\/$/, "") + "/demonstration/" + path.join("/") + "/", {
      method: upstreamMethod, body, headers: outgoing, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(16000),
    });
    if (upstream.status >= 500) return fail(upstream.status === 503 ? 503 : 502, unavailable);
    if (!upstream.headers.get("content-type")?.toLowerCase().includes("application/json")) return fail(502, unavailable);
    const payload: unknown = await upstream.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fail(502, unavailable);
    const { token, ...rest } = payload as Record<string, unknown>;
    if (!upstream.ok) {
      const response = fail(upstream.status, typeof rest.detail === "string" ? rest.detail.slice(0, 300) : "Операция не выполнена.", typeof rest.code === "string" ? rest.code : undefined);
      const retry = upstream.headers.get("retry-after");
      if (retry && /^[0-9]{1,5}$/.test(retry)) response.headers.set("Retry-After", retry);
      if (mode === "session" && path.length === 1 && upstream.status === 404 && rest.code === "demo_session_unavailable")
        response.cookies.set(cookie, "", { ...cookieOptions, maxAge: 0 });
      return response;
    }
    const session = rest.session as { expiresAt?: string; state?: string } | undefined;
    const response = NextResponse.json(rest, { status: upstream.status, headers });
    if (method === "POST" && path[0] === "sessions") {
      const age = cookieLifetime(session?.expiresAt || "");
      if (typeof token !== "string" || !demoToken.test(token) || !age) return fail(502, unavailable);
      response.cookies.set(cookie, token, { ...cookieOptions, maxAge: age });
    } else if (mode === "session" && session?.state === "revoked") {
      response.cookies.set(cookie, "", { ...cookieOptions, maxAge: 0 });
    }
    return response;
  } catch { return fail(503, unavailable); }
}

export const GET = proxy, POST = proxy, PATCH = proxy;

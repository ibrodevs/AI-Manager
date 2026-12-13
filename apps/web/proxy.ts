import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { accessCookieSeconds, DJANGO_COOKIE, DJANGO_REFRESH_COOKIE, djangoCookieOptions, refreshCookieSeconds, validDjangoTokens } from "@/lib/django-session-cookies";
import { DEMO_IMPORT_PATH, demoWorkspaceIntent, identityReturn } from "@/lib/identity-return";

const PROTECTED = ["/app", "/admin", "/onboarding"];
const isProtected = (path: string) => PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

function toLogin(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const path = req.nextUrl.pathname;
  const demo = (path === "/workspaces" || path === "/account") && demoWorkspaceIntent(req.nextUrl.searchParams.get("continue"));
  const next = demo ? DEMO_IMPORT_PATH : identityReturn(path);
  if (next !== "/app") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

/**
 * supabase: обновляет access-токен в cookies (@supabase/ssr) и не пускает без сессии в приватные маршруты.
 * Полная проверка (пользователь + членство в компании) — в layout кабинета.
 * mock: быстрый редирект по cookie сессии.
 */
export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/audio/demos" || path.startsWith("/audio/demos/")) {
    return process.env.MARKETING_APPROVED_RECORDINGS === "1"
      ? NextResponse.next()
      : new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if ((process.env.DATA_SOURCE ?? "django") === "django") {
    const djangoPrivate = isProtected(path) || path === "/account" || path === "/workspaces" || (path === "/platform" || path.startsWith("/platform/"));
    if (!djangoPrivate || req.cookies.has(DJANGO_COOKIE)) return NextResponse.next();
    const refreshToken = req.cookies.get(DJANGO_REFRESH_COOKIE)?.value;
    if (!refreshToken) return toLogin(req);
    // Do not rotate on background prefetch: do it on the actual navigation.
    if (req.headers.has("next-router-prefetch") || req.headers.get("purpose") === "prefetch") return new NextResponse(null, { status: 204 });
    const apiUrl = process.env.DJANGO_API_URL ?? "http://127.0.0.1:8000/api/v1";
    try {
      const response = await fetch(`${apiUrl.replace(/\/$/, "")}/auth/refresh/`, {
        method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        // Don't clear cookies here: a concurrent request may have rotated them.
        if ([400, 401, 403].includes(response.status)) return toLogin(req);
        return new NextResponse("Сервис сессий временно недоступен.", { status: 503 });
      }
      const tokens: unknown = await response.json();
      if (!validDjangoTokens(tokens) || !tokens.refreshToken) return new NextResponse("Некорректный ответ сервиса сессий.", { status: 502 });
      req.cookies.set(DJANGO_COOKIE, tokens.token);
      req.cookies.set(DJANGO_REFRESH_COOKIE, tokens.refreshToken);
      const result = NextResponse.next({ request: { headers: req.headers } });
      result.cookies.set(DJANGO_COOKIE, tokens.token, djangoCookieOptions(accessCookieSeconds(tokens)));
      result.cookies.set(DJANGO_REFRESH_COOKIE, tokens.refreshToken, djangoCookieOptions(refreshCookieSeconds(tokens)));
      return result;
    } catch {
      return new NextResponse("Сервис сессий временно недоступен.", { status: 503 });
    }
  }
  if (process.env.DATA_SOURCE !== "supabase") {
    if (isProtected(path) && !req.cookies.has("all_session")) return toLogin(req);
    return NextResponse.next();
  }
  let res = NextResponse.next({ request: req });
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return isProtected(path) ? toLogin(req) : res;
  const sb = createServerClient(url, key, {
    // Те же параметры cookie, что в lib/supabase/server.ts (httpOnly: токены недоступны JS страницы)
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        for (const c of list) req.cookies.set(c.name, c.value);
        res = NextResponse.next({ request: req });
        for (const c of list) res.cookies.set(c.name, c.value, c.options);
      },
    },
  });
  // Проверяем подпись JWT и при необходимости обновляем cookies. В отличие от
  // getUser(), getClaims() не делает обязательный сетевой Auth-запрос на
  // каждый переход при асимметричных ключах Supabase.
  const { data, error } = await sb.auth.getClaims();
  if ((error || !data?.claims?.sub) && isProtected(path)) {
    const redirect = toLogin(req);
    for (const c of res.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }
  return res;
}

export const config = {
  // Do not run session refresh for ordinary public files; demo audio has its own
  // explicit publication gate above.
  matcher: ["/app/:path*", "/admin/:path*", "/onboarding/:path*", "/account", "/workspaces", "/platform/:path*", "/api/:path*", "/audio/demos/:path*"],
};

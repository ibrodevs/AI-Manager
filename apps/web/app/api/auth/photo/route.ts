import { cookies } from "next/headers";
import { env, isDjango } from "@/lib/env";
import { DJANGO_COOKIE } from "@/lib/django-session-cookies";

export async function GET() {
  const token = (await cookies()).get(DJANGO_COOKIE)?.value;
  if (!isDjango || !token) return new Response(null, { status: 404 });
  try {
    const res = await fetch(`${env.DJANGO_API_URL}/auth/photo/`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return new Response(null, { status: [401, 403, 404].includes(res.status) ? 404 : 502 });
    const mime = res.headers.get("Content-Type")?.split(";")[0];
    if (mime !== "image/jpeg" && mime !== "image/png") return new Response(null, { status: 502 });
    return new Response(res.body, { headers: { "Content-Type": mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch { return new Response(null, { status: 503 }); }
}

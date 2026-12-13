import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DJANGO_COOKIE } from "@/lib/django-session-cookies";
import { isDjango } from "@/lib/env";
import { DEMO_IMPORT_PATH, DEMO_WORKSPACES_PATH, identityLink } from "@/lib/identity-return";
import { selectOrganization } from "@/lib/organization-actions";

const MAX_FORM = 256;
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function POST(request: Request) {
  if (!isDjango) return new Response(null, { status: 404, headers });
  const origin = process.env.PUBLIC_APP_ORIGIN || new URL(request.url).origin;
  if (request.headers.get("origin") !== origin ||
    ![null, "none", "same-origin"].includes(request.headers.get("sec-fetch-site")))
    return new Response(null, { status: 403, headers });
  const send = (path: string) => {
    const next = NextResponse.redirect(new URL(path, origin), 303);
    for (const [name, value] of Object.entries(headers)) next.headers.set(name, value);
    return next;
  };
  if (!(await cookies()).has(DJANGO_COOKIE)) return send(identityLink("/login", DEMO_IMPORT_PATH));
  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get("content-type") ?? ""))
    return new Response(null, { status: 415, headers });
  const reader = request.body?.getReader();
  if (!reader || Number(request.headers.get("content-length") ?? 0) > MAX_FORM)
    return new Response(null, { status: 400, headers });
  let body = "", size = 0;
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > MAX_FORM) { await reader.cancel().catch(() => {}); return new Response(null, { status: 413, headers }); }
      body += decoder.decode(part.value, { stream: true });
    }
    body += decoder.decode();
  } catch { return new Response(null, { status: 400, headers }); }
  const parameters = new URLSearchParams(body);
  const companyId = parameters.get("companyId");
  if (parameters.size !== 1 || !companyId) return new Response(null, { status: 400, headers });
  // This is the same organization selection and cookie as the ordinary cabinet.
  // A single 303 delivers a fresh document without racing a React action refresh.
  const result = await selectOrganization(companyId, true);
  if (!result.ok && result.status === 401) return send(identityLink("/login", DEMO_IMPORT_PATH));
  return send(result.ok ? DEMO_IMPORT_PATH : DEMO_WORKSPACES_PATH + "&selection=failed");
}

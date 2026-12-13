import "server-only";
import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { DJANGO_COOKIE, DjangoError } from "@/lib/django";
import { env } from "@/lib/env";
import { MAX_REPORT_BYTES, mimeOf, reportJob, reportList, reportMime, reportOperation, reportRequest } from "./analytics-reports";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
function empty(status: number, wait?: string | null) {
  const result = new Headers(headers);
  if (status === 429 && wait && /^[1-9]\d{0,4}$/.test(wait)) result.set("Retry-After", wait);
  return new Response(null, { status, headers: result });
}

// The JSON forms, receipt and file have separate bounds even without Content-Length.
async function bounded(input: Request | Response, max: number) {
  const reader = input.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > max) { await reader.cancel(); return null; }
    chunks.push(part.value);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  return data;
}

function json(data: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder().decode(data)); } catch { return null; }
}

// Called only after the platform proxy's same-origin check on mutations.
// Never use browser-provided actor IDs, company selection, MIME or filenames upstream.
export async function analyticsReportProxy(request: Request, parts: string[]) {
  const operation = reportOperation(request.method, parts);
  if (!operation || new URL(request.url).search) return empty(404);
  if (operation === "file" && (request.headers.get("sec-purpose") || request.headers.get("purpose"))) return empty(403);
  try {
    const token = (await cookies()).get(DJANGO_COOKIE)?.value;
    if (!token) return empty(401);
    const session = await getSession();
    if (!session) return empty(401);
    if (!["owner", "admin"].includes(session.member.role) || session.supportMode) return empty(403);
    // A tab may still be displaying a different tenant or membership after a switch.
    if (request.headers.get("X-Report-Scope") !== session.companyId + ":" + session.member.id) return empty(403);
    const out = new Headers({ Authorization: "Bearer " + token, "X-Company-ID": session.companyId });
    let body: string | undefined;
    if (operation === "create") {
      if (mimeOf(request) !== "application/json") return empty(415);
      const data = await bounded(request, 1024);
      if (!data) return empty(413);
      const parsed = reportRequest.safeParse(json(data));
      if (!parsed.success) return empty(400);
      body = JSON.stringify(parsed.data);
      out.set("Content-Type", "application/json");
    } else if (request.body && !(await bounded(request, 0))) {
      // Next may expose an empty stream for a bodyless DELETE.
      return empty(400);
    }

    const path = ["analytics", "exports", ...parts].join("/");
    const response = await fetch(env.DJANGO_API_URL + "/platform-management/" + path + "/", {
      method: request.method, headers: out, body, cache: "no-store", redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
    });
    if (!response.ok) return empty(response.status, response.headers.get("Retry-After"));
    if (operation === "discard") return empty(response.status === 204 ? 204 : 502);
    if (response.status !== (operation === "create" ? 202 : 200)) return empty(502);
    const mime = mimeOf(response);
    if (operation === "file") {
      const extension = mime === reportMime.csv ? "csv" : mime === reportMime.xlsx ? "xlsx" : null;
      if (!extension) return empty(502);
      const data = await bounded(response, MAX_REPORT_BYTES);
      if (!data?.length) return empty(502);
      return new Response(data, { headers: {
        ...headers,
        "Content-Type": extension === "csv" ? "text/csv; charset=utf-8" : reportMime.xlsx,
        "Content-Disposition": 'attachment; filename="all-manager-analytics.' + extension + '"',
        "Content-Security-Policy": "default-src 'none'; sandbox",
      } });
    }
    if (mime !== "application/json") return empty(502);
    const data = await bounded(response, 16 * 1024);
    if (!data) return empty(502);
    const result = (operation === "list" ? reportList : reportJob).safeParse(json(data));
    if (!result.success || (operation === "status" && (!("id" in result.data) || result.data.id !== parts[0]))) return empty(502);
    return Response.json(result.data, { status: response.status, headers });
  } catch (error) {
    if (error instanceof DjangoError) return empty(error.status, error.retryAfterSeconds?.toString());
    return empty(503);
  }
}

import { env, isDjango } from "@/lib/env";

type Context = { params: Promise<{ publicId: string; parts?: string[] }> };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const writer = new Set(["session", "messages", "receipt", "finish"]);
const reader = new Set(["history", "logo"]);
const MAX_BODY = 1024 * 1024 + 60 * 1024;
const contentTypes = ["application/json", "multipart/form-data"];
const approvedHeaders = ["content-type", "authorization"];

function origin(request: Request) {
  const candidate = request.headers.get("origin");
  try {
    if (!candidate || candidate.length > 260) return null;
    const url = new URL(candidate);
    return url.origin === candidate && ["http:", "https:"].includes(url.protocol) ? candidate : null;
  } catch { return null; }
}
function actualPath(parts: string[], method: string) {
  if (!parts.length && method === "GET") return "";
  if (parts.length === 1 && (method === "GET" ? reader.has(parts[0]!) : writer.has(parts[0]!))) return parts[0] + "/";
  if (parts.length === 2 && parts[0] === "files" && uuid.test(parts[1]!) && method === "GET") return `files/${parts[1]}/`;
  return null;
}
function approved(origin: string) {
  return new Headers({ "Access-Control-Allow-Origin": origin, "Cache-Control": "private, no-store",
    "Access-Control-Expose-Headers": "Content-Disposition, Retry-After", Vary: "Origin",
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" });
}
function reject(status = 404) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", Vary: "Origin" } });
}
async function limitedBuffer(request: Request) {
  const known = Number(request.headers.get("content-length") || 0);
  if (!Number.isFinite(known) || known < 0 || known > MAX_BODY) throw new RangeError("request too large");
  const stream = request.body?.getReader();
  const chunks = [];
  let total = 0;
  try {
    if (stream) for (;;) {
      const item = await stream.read();
      if (item.done) break;
      total += item.value.length;
      if (total > MAX_BODY) { await stream.cancel(); throw new RangeError("request too large"); }
      chunks.push(item.value);
    }
  } finally { stream?.releaseLock(); }
  const result = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) { result.set(chunk, position); position += chunk.length; }
  return result;
}
const api = (publicId: string) => `${env.DJANGO_API_URL.replace(/\/$/, "")}/communications/widget/public/${publicId}/`;
const fetchNoStore = { cache: "no-store" as const, redirect: "error" as const };

export async function OPTIONS(request: Request, context: Context) {
  if (!isDjango) return reject();
  const { publicId, parts } = await context.params;
  const site = origin(request);
  const method = request.headers.get("Access-Control-Request-Method")?.toUpperCase();
  if (!site || !uuid.test(publicId) || !method || !["GET", "POST"].includes(method) || actualPath(parts ?? [], method) === null) return reject();
  const requested = (request.headers.get("Access-Control-Request-Headers") ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  if (requested.some((h) => !approvedHeaders.includes(h))) return reject();
  try {
    const res = await fetch(api(publicId), { ...fetchNoStore, headers: { Origin: site }, signal: AbortSignal.timeout(7_000) });
    if (!res.ok || res.headers.get("X-Widget-Origin") !== site) return reject(res.status === 429 ? 429 : 404);
    const headers = approved(site);
    headers.set("Access-Control-Allow-Methods", method);
    headers.set("Access-Control-Allow-Headers", approvedHeaders.join(", "));
    headers.set("Access-Control-Max-Age", "60");
    headers.set("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
    return new Response(null, { status: 204, headers });
  } catch { return reject(503); }
}

async function forward(request: Request, context: Context) {
  if (!isDjango) return reject();
  const { publicId, parts } = await context.params;
  const site = origin(request);
  const path = actualPath(parts ?? [], request.method);
  if (!site || !uuid.test(publicId) || path === null) return reject();
  const headers = new Headers({ Origin: site });
  const auth = request.headers.get("authorization");
  if (auth && /^Widget [a-f0-9]{64}$/.test(auth)) headers.set("Authorization", auth);
  const after = new URL(request.url).searchParams.get("after");
  const tail = path === "history/" && after ? `?after=${encodeURIComponent(after.slice(0, 80))}` : "";
  const mime = request.headers.get("content-type");
  let body;
  if (request.method === "POST") {
    if (!mime || !contentTypes.includes(mime.split(";")[0]!.trim().toLowerCase()) || mime.length > 200) return reject(415);
    headers.set("Content-Type", mime);
    try { body = await limitedBuffer(request); }
    catch { return reject(413); }
  }
  try {
    const upstream = await fetch(api(publicId) + path + tail, { ...fetchNoStore, method: request.method, headers, body, signal: AbortSignal.timeout(15_000) });
    if (upstream.headers.get("X-Widget-Origin") !== site) return reject(upstream.status === 429 ? 429 : 404);
    const response = approved(site);
    if (upstream.status >= 500) return Response.json({ detail: "Чат временно недоступен." }, { status: 503, headers: response });
    for (const name of ["Content-Type", "Content-Disposition", "Retry-After"]) {
      const val = upstream.headers.get(name);
      if (val) response.set(name, val);
    }
    return new Response(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers: response });
  } catch { return reject(503); }
}

export async function GET(request: Request, context: Context) { return forward(request, context); }
export async function POST(request: Request, context: Context) { return forward(request, context); }

import { cookies } from "next/headers";
import { DJANGO_COOKIE } from "@/lib/django";
import { env, isDjango } from "@/lib/env";

export async function GET(_: Request, { params }: { params: Promise<{ leadId: string; fileId: string }> }) {
  if (!isDjango) return new Response(null, { status: 404 });
  const { leadId, fileId } = await params;
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  if (!uuid.test(leadId) || !uuid.test(fileId)) return new Response(null, { status: 404 });
  const jar = await cookies();
  const token = jar.get(DJANGO_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });
  const company = jar.get("company")?.value;
  let upstream: Response;
  try { upstream = await fetch(`${env.DJANGO_API_URL}/business/crm/leads/${leadId}/files/${fileId}/`, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${token}`, ...(company ? { "X-Company-ID": company } : {}) },
  }); } catch { return new Response(null, { status: 503 }); }
  if (!upstream.ok) return new Response(null, { status: upstream.status });
  return new Response(upstream.body, { headers: { "Content-Type": "application/octet-stream",
    "Content-Disposition": upstream.headers.get("Content-Disposition") || "attachment",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy":"same-origin",
  } });
}

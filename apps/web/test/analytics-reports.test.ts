import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MAX_REPORT_BYTES, REPORTS, reportJob, reportList, reportMime, reportOperation, reportRequest } from "@/lib/analytics-reports";
import { DELETE, GET, POST } from "@/app/api/platform-management/[...route]/route";

const { session, cookie } = vi.hoisted(() => ({ session: vi.fn(), cookie: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: cookie }) }));
vi.mock("@/lib/auth", () => ({ getSession: session }));
vi.mock("@/lib/env", () => ({ isDjango: true, env: { DJANGO_API_URL: "http://localhost:8000/api/v1" } }));

const owner = { member: { role: "owner", id: "owner-1" }, companyId: "company-a" };
const scope = "company-a:owner-1";
const origin = "http://localhost:3000";
const id = "8e483305-b1f1-5d19-b33f-455e322842eb";
const filters = { from: "2024-11-06", to: "2024-11-06", branch: null, employee: null };
const input = { requestId: id, fileType: "csv", ...filters };
const now = "2026-12-13T11:00:00Z";
const job = { id, fileType: "csv", status: "queued", filters, timezone: "Asia/Bishkek", createdAt: now,
  expiresAt: "2026-12-13T11:15:00Z", completedAt: null, size: 0 };
const upstream = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
  vi.stubEnv("PUBLIC_APP_ORIGIN", origin);
  cookie.mockReturnValue({ value: "synthetic-session" });
  session.mockResolvedValue(owner);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function request(method: "POST" | "GET" | "DELETE", path: string[] = [], data?: unknown, headers: Record<string, string> = {}) {
  const url = origin + [REPORTS, ...path].join("/");
  return ({ GET, POST, DELETE })[method](new Request(url, {
    method, headers: { Origin: origin, "X-Report-Scope": scope, "Content-Type": "application/json", ...headers },
    body: data === undefined ? undefined : JSON.stringify(data),
  }), { params: Promise.resolve({ route: ["analytics", "exports", ...path] }) });
}

it("admits only the five background operations and validated filters", () => {
  expect(reportOperation("GET", [])).toBe("list");
  expect(reportOperation("POST", [])).toBe("create");
  expect(reportOperation("GET", [id])).toBe("status");
  expect(reportOperation("DELETE", [id])).toBe("discard");
  expect(reportOperation("GET", [id, "file"])).toBe("file");
  expect(reportOperation("GET", ["foreign", "file"])).toBeNull();
  expect(reportOperation("DELETE", [id, "file"])).toBeNull();
  expect(reportOperation("POST", [id])).toBeNull();
  expect(reportRequest.safeParse(input).success).toBe(true);
  expect(reportRequest.safeParse({ ...input, from: "2024-02-31" }).success).toBe(false);
  expect(reportRequest.safeParse({ ...input, email: "synthetic@example.invalid" }).success).toBe(false);
});

it("never interprets invalid, excessive or private data as a successful report", () => {
  expect(reportList.safeParse({}).success).toBe(false);
  expect(reportList.safeParse({ items: Array(11).fill(job) }).success).toBe(false);
  expect(reportJob.safeParse({ ...job, sealed_result: "private" }).success).toBe(false);
  expect(reportJob.safeParse({ ...job, status: "ready" }).success).toBe(false);
  expect(reportJob.safeParse({ ...job, status: "ready", completedAt: now, size: 100 }).success).toBe(true);
  for (const status of ["failed", "cancelled", "expired"]) {
    expect(reportJob.safeParse({ ...job, status, size: 0 }).success).toBe(true);
    expect(reportJob.safeParse({ ...job, status, size: 1 }).success).toBe(false);
  }
});

it("blocks stale tabs, prefetches, unavailable memberships and non-owner requests before hand-off", async () => {
  expect((await request("POST", [], input, { Origin: "https://example.invalid" })).status).toBe(403);
  expect((await request("GET", [id, "file"], undefined, { "Sec-Purpose": "prefetch" })).status).toBe(403);
  expect((await request("GET", [], undefined, { "X-Report-Scope": "company-b:owner-1" })).status).toBe(403);
  expect((await request("POST", [], { ...input, companyId: "company-b" })).status).toBe(400);
  expect((await request("POST", [], { ...input, body: "x".repeat(1200) })).status).toBe(413);
  session.mockResolvedValueOnce({ ...owner, supportMode: true });
  expect((await request("GET")).status).toBe(403);
  session.mockResolvedValueOnce({ ...owner, member: { role: "staff", id: "owner-1" } });
  expect((await request("GET")).status).toBe(403);
  session.mockResolvedValueOnce(null);
  expect((await request("GET")).status).toBe(401);
  expect(upstream).not.toHaveBeenCalled();
});

it("keeps author credentials on the server, validates 202 and only accepts bodyless 204 for discard", async () => {
  upstream.mockResolvedValueOnce(Response.json(job, { status: 202 }));
  const response = await request("POST", [], input);
  expect(response.status).toBe(202);
  expect(await response.json()).toEqual(job);
  const [url, init] = upstream.mock.calls[0]!;
  expect(url).toBe("http://localhost:8000/api/v1/platform-management/analytics/exports/");
  expect(init.headers.get("Authorization")).toBe("Bearer synthetic-session");
  expect(init.headers.get("X-Company-ID")).toBe("company-a");
  expect(init.headers.get("X-Report-Scope")).toBeNull();
  expect(init.cache).toBe("no-store");
  expect(init.redirect).toBe("error");
  expect(JSON.parse(init.body)).toEqual(input);
  upstream.mockResolvedValueOnce(Response.json(job));
  expect((await request("POST", [], input)).status).toBe(502);
  upstream.mockResolvedValueOnce(Response.json({ items: [] }));
  expect((await request("DELETE", [id])).status).toBe(502);
  upstream.mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect((await request("DELETE", [id])).status).toBe(204);
  expect((await request("DELETE", [id], { extra: true })).status).toBe(400);
  upstream.mockResolvedValueOnce(new Response(null, { status: 204 }));
  const bodyless = new Request(origin + REPORTS + "/" + id, { method: "DELETE", body: "",
    headers: { Origin: origin, "X-Report-Scope": scope } });
  expect(bodyless.body).not.toBeNull();
  const result = await DELETE(bodyless, { params: Promise.resolve({ route: ["analytics", "exports", id] }) });
  expect(result.status).toBe(204);
});

it("never forwards arbitrary attachment types, oversized files or upstream filenames", async () => {
  for (const [format, mime] of Object.entries(reportMime)) {
    upstream.mockResolvedValueOnce(new Response("abc", { headers: {
      "Content-Type": mime, "Content-Disposition": "inline; filename=private", "Set-Cookie": "private=1",
    } }));
    const result = await request("GET", [id, "file"]);
    expect(result.status).toBe(200);
    expect(result.headers.get("Content-Disposition")).toBe('attachment; filename="all-manager-analytics.' + format + '"');
    expect(result.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    expect(result.headers.has("Set-Cookie")).toBe(false);
  }
  upstream.mockResolvedValueOnce(new Response("<html/>", { headers: { "Content-Type": "text/html" } }));
  expect((await request("GET", [id, "file"])).status).toBe(502);
  upstream.mockResolvedValueOnce(new Response(new Uint8Array(MAX_REPORT_BYTES + 1), { headers: { "Content-Type": reportMime.csv } }));
  expect((await request("GET", [id, "file"])).status).toBe(502);
});

it("keeps auth, expiry, conflict and throttling distinct, never reflects upstream content or retries a POST", async () => {
  for (const status of [401, 403, 404, 409, 410, 429, 503]) {
    upstream.mockResolvedValueOnce(new Response("private detail", { status, headers: { "Retry-After": "30" } }));
    const result = await request("GET", [id, "file"]);
    expect(result.status).toBe(status);
    expect(await result.text()).toBe("");
    expect(result.headers.get("Retry-After")).toBe(status === 429 ? "30" : null);
  }
  upstream.mockClear().mockRejectedValueOnce(new Error("closed"));
  expect((await request("POST", [], input)).status).toBe(503);
  expect(upstream).toHaveBeenCalledTimes(1);
});

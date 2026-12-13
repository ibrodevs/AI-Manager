import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCookie, revalidate } = vi.hoisted(() => ({ getCookie: vi.fn(), revalidate: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: getCookie }) }));
vi.mock("next/cache", () => ({ revalidatePath: revalidate }));
import { djangoAction, djangoFetch } from "../lib/django";

beforeEach(() => { vi.clearAllMocks(); getCookie.mockImplementation((key) => key === "all_django_session" ? { value: "test-session" } : key === "company" ? { value: "test-company" } : undefined); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Django transport errors never produce successful actions", () => {
  it("forwards the session and tenant through server headers without caching", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({ id: "saved" })); vi.stubGlobal("fetch", fetch);
    expect(await djangoFetch("/read/getCompany/")).toEqual({ id: "saved" });
    const init = fetch.mock.calls[0]![1];
    expect(init.headers.get("Authorization")).toBe("Bearer test-session");
    expect(init.headers.get("X-Company-ID")).toBe("test-company");
    expect(init.cache).toBe("no-store");
  });
  it("uses the company captured by the page rather than a later tab's selection", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({ id: "saved" })); vi.stubGlobal("fetch", fetch);
    await djangoFetch("/org/company/", { method: "PATCH", companyId: "page-company", body: JSON.stringify({ name: "Synthetic company" }) });
    expect(fetch.mock.calls[0]![1].headers.get("X-Company-ID")).toBe("page-company");
    await djangoFetch("/org/companies/", { companyId: null });
    expect(fetch.mock.calls[1]![1].headers.has("X-Company-ID")).toBe(false);
  });

  it("leaves multipart content type and boundary to fetch while retaining tenant authorization", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ hasLogo: true })); vi.stubGlobal("fetch", fetch);
    const body = new FormData();
    body.set("logo", new File(["synthetic fixture"], "logo.png", { type: "image/png" }));
    await djangoFetch("/org/company/logo/", { method: "POST", companyId: "page-company", body });
    expect(fetch.mock.calls[0]![1].headers.has("Content-Type")).toBe(false);
    expect(fetch.mock.calls[0]![1].headers.get("X-Company-ID")).toBe("page-company");
    expect(fetch.mock.calls[0]![1].body).toBe(body);
  });

  it.each([401, 403, 404, 409, 500, 503])("rejects HTTP %s without success or revalidation", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ detail: "test error" }, { status })));
    const result = await djangoAction("createLead", [{}]);
    expect(result.ok).toBe(false); expect(revalidate).not.toHaveBeenCalled();
    if (status >= 500) expect(result).toEqual({ ok: false, error: "Сервер временно недоступен. Повторите попытку." });
  });
  it.each([
    [429, "49", 49], [429, "-5", undefined], [429, "retry in 30 seconds", undefined],
    [429, "99999999999", undefined], [503, "49", undefined],
  ] as const)("uses Retry-After only for throttled responses: %s, %s", async (status, value, expected) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ detail: "Expected available in 99 seconds." },
      { status, headers: { "Retry-After": value } }));
    vi.stubGlobal("fetch", fetch);
    await expect(djangoFetch("/auth/login/", { method: "POST" })).rejects.toMatchObject({ status, retryAfterSeconds: expected });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("reports unavailable Django to reads and actions", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("connection refused")));
    await expect(djangoFetch("/read/getCompany/")).rejects.toMatchObject({ status: 503 });
    expect((await djangoAction("createLead", [{}])).ok).toBe(false);
    expect(revalidate).not.toHaveBeenCalled();
  });
  it("retries one interrupted GET with the same deadline, but does not retry an HTTP response", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError("socket closed")).mockResolvedValueOnce(Response.json({ id: "saved" }));
    vi.stubGlobal("fetch", fetch);
    await expect(djangoFetch("/read/getCompany/")).resolves.toEqual({ id: "saved" });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]?.[1].signal).toBe(fetch.mock.calls[1]?.[1].signal);
    fetch.mockClear().mockResolvedValueOnce(Response.json({ detail: "unavailable" }, { status: 503 }));
    await expect(djangoFetch("/read/getCompany/")).rejects.toMatchObject({ status: 503 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("caps failing reads at two attempts and never replays a failed write", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("socket closed")); vi.stubGlobal("fetch", fetch);
    await expect(djangoFetch("/read/getCompany/")).rejects.toMatchObject({ status: 503 }); expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockClear();
    expect((await djangoAction("publishQuestionnaire", [])).ok).toBe(false); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("does not invalidate unrelated cabinet routes after publishing accepted knowledge", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json(2)));
    await expect(djangoAction("publishQuestionnaire", [])).resolves.toEqual({ ok: true, data: 2 });
    expect(revalidate).not.toHaveBeenCalled();
  });
  it("rejects malformed successful responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("upstream HTML")));
    expect((await djangoAction("createLead", [{}])).ok).toBe(false);
  });
});

it("does not allow mock authentication in production even with the legacy flag", async () => {
  vi.resetModules(); vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("DATA_SOURCE", "mock"); vi.stubEnv("ALLOW_MOCK_AUTH", "1");
  const { mockAuthAllowed } = await import("../lib/env");
  expect(mockAuthAllowed).toBe(false);
});

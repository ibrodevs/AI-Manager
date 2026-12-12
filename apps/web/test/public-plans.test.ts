import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DJANGO_API_URL", "http://127.0.0.1:8000/api/v1");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("commercial promises", () => {
  it.each(["supabase", "mock"])("never publishes fixture prices or calls Django with %s", async (mode) => {
    vi.stubEnv("DATA_SOURCE", mode);
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SUPABASE_ANON_KEY", "synthetic-not-a-real-key");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const { publicPlans } = await import("../lib/public-plans");
    expect(await publicPlans()).toEqual({ available: false, plans: [] });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("shows no prices when Django returns an approved but empty catalogue", async () => {
    vi.stubEnv("DATA_SOURCE", "django");
    const fetcher = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetcher);
    const { publicPlans } = await import("../lib/public-plans");
    expect(await publicPlans()).toEqual({ available: true, plans: [] });
    expect(fetcher).toHaveBeenCalledWith("http://127.0.0.1:8000/api/v1/platform-management/plans/catalog/", expect.objectContaining({ cache: "no-store" }));
  });

  it("preserves only Django catalog data, including an unpublished price and no private fields", async () => {
    vi.stubEnv("DATA_SOURCE", "django");
    const row = { code: "synthetic", label: "Synthetic plan", version: 4, description: "", priceMinor: null, currency: null };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([{ ...row, privateNote: "synthetic" }])));
    const { publicPlans } = await import("../lib/public-plans");
    expect(await publicPlans()).toEqual({ available: true, plans: [row] });
  });

  it("does not invent prices on upstream failure or schema mismatch", async () => {
    vi.stubEnv("DATA_SOURCE", "django");
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 503 })).mockResolvedValueOnce(Response.json([{ name: "obsolete fixture" }]));
    vi.stubGlobal("fetch", fetcher);
    const { publicPlans } = await import("../lib/public-plans");
    expect(await publicPlans()).toEqual({ available: false, plans: [] });
    expect(await publicPlans()).toEqual({ available: false, plans: [] });
  });
});

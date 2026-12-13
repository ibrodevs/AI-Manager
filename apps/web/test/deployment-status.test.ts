import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { DATA_SOURCE: "django", DJANGO_API_URL: "https://api.example.test/api/v1" } }));
import { GET } from "@/app/api/deployment-status/route";

describe("published deployment status", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("checks the configured Django origin and reports database/cache readiness", async () => {
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
      status: "ready", checks: { database: "ok", cache: "ok" },
    }));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ready", backendReady: true });
    expect(request.mock.calls[0]?.[0].toString()).toBe("https://api.example.test/ready/");
  });

  it("does not claim readiness when the backend is unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("backend unreachable"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "degraded", backendReady: false });
  });
});

describe("Stage 7 release identity", () => {
  const a = "11".repeat(20), b = "22".repeat(20);
  beforeEach(() => {
    vi.restoreAllMocks();
    for (const name of ["RENDER_GIT_COMMIT", "VERCEL_GIT_COMMIT_SHA", "RELEASE_COMMIT_SHA", "EXPECTED_BACKEND_COMMIT", "REQUIRE_RELEASE_IDENTITY"]) vi.stubEnv(name, "");
  });
  afterEach(() => vi.unstubAllEnvs());
  function backend(commit: string | null) {
    vi.spyOn(globalThis,"fetch").mockResolvedValue(Response.json({status:"ready", checks:{database:"ok",cache:"ok"},backendCommit:commit}));
  }
  it("matches the actual Render pair rather than only the Vercel variable", async () => {
    vi.stubEnv("RENDER_GIT_COMMIT", a); vi.stubEnv("EXPECTED_BACKEND_COMMIT", b); vi.stubEnv("REQUIRE_RELEASE_IDENTITY","1"); backend(b);
    const response=await GET(); expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ frontendCommit:a,backendCommit:b,pairStatus:"matched" });
  });
  it("does not close the release gate for an old backend",async()=>{
    vi.stubEnv("EXPECTED_BACKEND_COMMIT",a); vi.stubEnv("RENDER_GIT_COMMIT",b); backend(b);
    const response=await GET(); expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ backendReady:true, pairStatus:"mismatch" });
  });
  it("never echoes an invalid value and never substitutes an imagined commit",async()=>{
    vi.stubEnv("REQUIRE_RELEASE_IDENTITY","1");vi.stubEnv("RENDER_GIT_COMMIT","unknown-and-not-for-output");backend(null);
    const response=await GET();expect(response.status).toBe(503);const body=await response.json();
    expect(body.frontendCommit).toBe(null);expect(body.backendCommit).toBe(null);expect(JSON.stringify(body)).not.toContain("unknown-and-not-for-output");
  });
});

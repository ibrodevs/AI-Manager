import { beforeEach, describe, expect, it, vi } from "vitest";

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

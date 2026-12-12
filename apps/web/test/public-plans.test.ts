import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

beforeEach(() => { vi.resetModules(); vi.stubEnv("NODE_ENV", "production"); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
describe("commercial promises", () => {
  for (const mode of ["django", "supabase", "mock"]) {
    it(`never publishes fixture prices in production with ${mode}`, async () => {
      vi.stubEnv("DATA_SOURCE", mode);
      vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
      vi.stubEnv("SUPABASE_ANON_KEY", "synthetic-not-a-real-key");
      const { publicPlans } = await import("../lib/public-plans");
      expect(await publicPlans()).toEqual([]);
    });
  }
});

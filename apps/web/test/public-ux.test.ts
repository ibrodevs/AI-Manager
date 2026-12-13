import { afterEach, describe, expect, it, vi } from "vitest";
import ky from "@/messages/ky.json";
import ru from "@/messages/ru.json";
import { readIdentityChannels, runIdentityFlow } from "@/lib/django-identity-actions";
import { loadCatalogue, readDemo } from "@/components/demonstration/public-data";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ isDjango: true, env: { DJANGO_API_URL: "http://127.0.0.1/api/v1" } }));

afterEach(() => vi.unstubAllGlobals());

function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || !value) return [prefix];
  return Object.entries(value).flatMap(([key, data]) => keys(data, prefix + "." + key)).sort();
}

describe("public journeys", () => {
  it.each(["auth", "authCore", "publicNav", "publicIntake", "demoWeb", "platformConsole", "platformIncidents", "knowledgeLibrary", "incidentSettings"] as const)("uses matching RU/KY keys for %s", section => {
    expect(keys(ky[section])).toEqual(keys(ru[section]));
  });

  it("distinguishes explicitly disabled verification from malformed and unavailable discovery", async () => {
    const off = { email: false, sms: false, google: false };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json(off))
      .mockResolvedValueOnce(Response.json({ email: true }))
      .mockResolvedValueOnce(new Response(null, { status: 503 })));
    expect(await readIdentityChannels()).toEqual(off);
    expect(await readIdentityChannels()).toEqual({ ...off, unavailable: true });
    expect(await readIdentityChannels()).toEqual({ ...off, unavailable: true });
  });

  it("passes a real retry interval to the form without inferring throttling on 503", async () => {
    const input = { mode: "password", step: "start", name: "", contact: "fixture@example.invalid", password: "test", consent: false, code: "" } as const;
    const failure = (status: number) => Response.json({ detail: "Expected available in 99 seconds." }, { status, headers: { "Retry-After": "48" } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(failure(429)).mockResolvedValueOnce(failure(503)));
    expect(await runIdentityFlow(input)).toMatchObject({ ok: false, status: 429, retryAfterSeconds: 48 });
    expect(await runIdentityFlow(input)).toMatchObject({ ok: false, status: 503, retryAfterSeconds: undefined });
  });

  it("rejects incomplete successes without treating a valid empty catalogue as a failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ enabled: true, templates: [] }))
      .mockResolvedValueOnce(Response.json({ enabled: true, templates: [{}] }))
      .mockResolvedValueOnce(Response.json({ session: { state: "finished" } })));
    await expect(loadCatalogue()).resolves.toEqual({ enabled: true, templates: [] });
    await expect(loadCatalogue()).rejects.toMatchObject({ code: "invalid_response" });
    await expect(readDemo("session/result")).rejects.toMatchObject({ code: "invalid_response" });
  });
});

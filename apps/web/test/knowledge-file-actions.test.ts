import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkKnowledgeFile, enqueueKnowledgeFile } from "@/lib/knowledge-file-actions";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: (key: string) => key === "company" ? { value: "other-tab" } : undefined }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ isDjango: true, env: { DJANGO_API_URL: "http://127.0.0.1/api/v1" } }));

const companyId = "aaa44dc3-42f5-406f-8521-27164114b77c";
const id = "aa6ebbe7-98e5-5844-a89c-8023eaa7dad8";
const correlation = "dfc8aa83-6ce0-4067-b027-25ec1bdc67b2";
const data = {
  id, title: "sample.txt", kind: "document", category: "", tags: [], body: "", assistantAllowed: false,
  archived: false, sourceName: "sample.txt", sourceKind: "txt", updatedAt: "2026-12-13T15:00:00Z",
  promotionPeriod: null, status: "queued",
};
const transport = vi.fn();
beforeEach(() => { transport.mockReset(); vi.stubGlobal("fetch", transport); });
afterEach(() => vi.unstubAllGlobals());

function payload() {
  const body = new FormData();
  body.set("kind", "document");
  body.set("requestId", correlation);
  body.set("file", new File(["Synthetic text"], "sample.txt"));
  return body;
}

it("posts to the rendered company and preserves the caller's request ID on an explicit retry", async () => {
  transport.mockRejectedValueOnce(new Error("No response")).mockResolvedValueOnce(Response.json(data, { status: 201 }));
  const form = payload();
  form.set("assistantAllowed", "true");
  await expect(enqueueKnowledgeFile(companyId, form)).resolves.toEqual({ ok: false, reason: "unconfirmed" });
  expect(transport).toHaveBeenCalledTimes(1);
  await expect(enqueueKnowledgeFile(companyId, form)).resolves.toEqual({ ok: true, data });
  for (const [url, init] of transport.mock.calls) {
    expect(url).toMatch(/documents\/upload\/\?background=1$/);
    expect(init.headers.get("X-Company-ID")).toBe(companyId);
    expect(init.headers.has("Content-Type")).toBe(false);
    expect(init.body.get("requestId")).toBe(correlation);
    expect(init.body.has("assistantAllowed")).toBe(false);
  }
});

it("never treats disabled storage or an inconsistent queued response as a ready draft", async () => {
  transport.mockResolvedValueOnce(Response.json({ code: "knowledge_storage_unavailable" }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ...data, assistantAllowed: true }, { status: 201 }));
  await expect(enqueueKnowledgeFile(companyId, payload())).resolves.toEqual({ ok: false, reason: "service" });
  await expect(enqueueKnowledgeFile(companyId, payload())).resolves.toEqual({ ok: false, reason: "unconfirmed" });
});

it.each(["queued", "expired", "failed", "cancelled", "ready"])("checks only the requested scoped row: %s", async status => {
  const row = { ...data, status, body: status === "ready" ? "Synthetic text" : "" };
  transport.mockResolvedValueOnce(Response.json({ items: [row], count: 1, page: 1, next: null }));
  await expect(checkKnowledgeFile(companyId, id)).resolves.toEqual({ ok: true, data: row });
  expect(transport.mock.calls[0]?.[0]).toContain("/entries/?id=" + id);
  expect(transport.mock.calls[0]?.[1].headers.get("X-Company-ID")).toBe(companyId);
});

it("rejects stale IDs, missing rows, extra rows, and invalid parameters", async () => {
  await expect(checkKnowledgeFile(companyId, "not-an-id")).resolves.toMatchObject({ ok: false });
  expect(transport).not.toHaveBeenCalled();
  const result = (items: unknown[]) => Response.json({ items, count: items.length, page: 1, next: null });
  transport.mockResolvedValueOnce(result([{ ...data, id: correlation }])).mockResolvedValueOnce(result([])).mockResolvedValueOnce(result([data, data]));
  await expect(checkKnowledgeFile(companyId, id)).resolves.toEqual({ ok: false, reason: "unknown" });
  await expect(checkKnowledgeFile(companyId, id)).resolves.toEqual({ ok: false, reason: "missing" });
  await expect(checkKnowledgeFile(companyId, id)).resolves.toEqual({ ok: false, reason: "unknown" });
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { samePhoneFilters } from "@/components/communications/phone-types";
import { exportPhone } from "@/lib/phone-actions";
import { readPhoneExport } from "@/lib/phone-export";
import ru from "@/messages/ru.json";
import ky from "@/messages/ky.json";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSession: session }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { DJANGO_API_URL: "http://127.0.0.1/api/v1" } }));

const companyId = "aa6ebbe7-98e5-5844-a89c-8023eaa7dad8";
const selection = { search: "Центр +1", branchId: "aaa44dc3-42f5-406f-8521-27164114b77c",
  direction: "inbound", disposition: "missed" };
const continuation = "synthetic_page_2==";
const records = Array.from({length: 1001}, (_, index) => ({ id: String(index), flags: ["Проверка"] }));
const first = { records: records.slice(0, 1000), maxRecords: 1000, count: 1000, hasMore: true, nextCursor: continuation };
const last = { records: records.slice(1000), maxRecords: 1000, count: 1, hasMore: false, nextCursor: null };
const transport = vi.fn();
beforeEach(() => {
  session.mockReset().mockResolvedValue({ companyId, member: { role: "owner" } });
  transport.mockReset();
  vi.stubGlobal("fetch", transport);
});
afterEach(() => vi.unstubAllGlobals());

it("opts in once per explicit part, preserving the filters but not journal paging or download metadata", async () => {
  transport.mockResolvedValueOnce(Response.json(first)).mockResolvedValueOnce(Response.json(last));
  const visible = { ...selection, limit: 25, offset: 25 };
  const a = await exportPhone(companyId, visible);
  expect(transport).toHaveBeenCalledTimes(1);
  if (!a.ok || !a.nextCursor) throw Error("expected another part");
  expect(a.file).toEqual({ records: first.records, maxRecords: 1000 });
  const b = await exportPhone(companyId, visible, a.nextCursor);
  expect(transport).toHaveBeenCalledTimes(2);
  if (!b.ok) throw Error("expected final part");
  expect(b.nextCursor).toBeNull();
  expect([...a.file.records, ...b.file.records]).toEqual(records);
  for (const [index, [url, init]] of transport.mock.calls.entries()) {
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/api/v1/communications/phone/calls/export/");
    expect(Object.fromEntries(parsed.searchParams)).toEqual({ ...selection, paged: "1", ...(index ? { cursor: continuation } : {}) });
    expect(init.headers.get("X-Company-ID")).toBe(companyId);
    expect(init.cache).toBe("no-store");
  }
});

it("accepts an exact 1000-row end or an empty live tail, not incomplete, repeated or older metadata", () => {
  const full = { ...first, hasMore: false, nextCursor: null };
  expect(readPhoneExport(full)?.nextCursor).toBeNull();
  expect(readPhoneExport({ ...last, count: 0, records: [] }, continuation)?.file.records).toEqual([]);
  expect(readPhoneExport(first, continuation)).toBeNull();
  expect(readPhoneExport({ ...last, count: 0 })).toBeNull();
  expect(readPhoneExport({ ...first, nextCursor: null })).toBeNull();
  expect(readPhoneExport({ records: first.records, maxRecords: 1000 })).toBeNull();
});

it("compares the applied search and all three filters independently of pagination", () => {
  expect(samePhoneFilters({}, { search: "", branchId: "" })).toBe(true);
  expect(samePhoneFilters(selection, { ...selection })).toBe(true);
  for (const key of Object.keys(selection)) {
    expect(samePhoneFilters(selection, { ...selection, [key]: "" })).toBe(false);
  }
});

it("does not export after a normal workspace change or loss of owner status", async () => {
  session.mockResolvedValueOnce({companyId: "other", member: {role: "owner"}})
    .mockResolvedValueOnce({companyId, member: {role: "staff"}}).mockResolvedValueOnce(null);
  for (let attempt=0; attempt<3; attempt++) {
    expect(await exportPhone(companyId, selection, continuation)).toEqual({ ok: false, reason: "denied" });
  }
  expect(transport).not.toHaveBeenCalled();
});

it("never auto-restarts a stale part or retries a rejected HTTP response without opting in", async () => {
  for (const [status, cursor, reason] of [
    [400, undefined, "unsupported"], [400, continuation, "stale"], [403, continuation, "denied"],
    [503, continuation, "unavailable"],
  ] as const) {
    transport.mockClear().mockResolvedValueOnce(Response.json({}, {status}));
    expect(await exportPhone(companyId, selection, cursor)).toEqual({ ok: false, reason });
    expect(transport).toHaveBeenCalledTimes(1);
  }
  expect(Object.keys(ru.calls.journal).sort()).toEqual(Object.keys(ky.calls.journal).sort());
});

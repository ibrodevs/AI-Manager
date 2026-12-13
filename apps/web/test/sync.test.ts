import { expect, it } from "vitest";
import { attempt, detail, mutation, operations, pending, type Mapping } from "@/lib/sync";
import ru from "@/messages/ru.json";
import ky from "@/messages/ky.json";

const mappingId = "a3c26596-acc6-57ae-ab71-ad72b9d8f8fb";
const id = "13892993-827c-48f8-a298-9e477d870b70";
const eventId = "9d4079dd-9b13-4e92-841b-a77a0345aaef";
const localId = "8bc398f3-3660-5253-8d31-84f3678241b2";
const fixture = {
  id, eventId, mappingId, status: "retry", reason: "provider_read_failed", createdAt: "2026-12-13T13:47:01Z",
  finishedAt: "2026-12-13T13:47:02Z", retryAllowed: true, externalDelivery: false,
};
const mapping = { id: mappingId, entity: "lead" as const, localId, remoteId: "row", remoteVersion: "",
  canPlan: false, canReview: false, latestAttempt: fixture };
const connection = { entity: "lead", provider: "google_sheets", target: "lab", state: "prepared", revision: 1,
  verified: false, externalDelivery: false, mappings: [mapping], history: [fixture] };
const mapped = (fields: object, options: Partial<Mapping> = {}): Mapping =>
  ({ ...mapping, latestAttempt: attempt.parse({ ...fixture, ...fields }), ...options });

it("projects only the scoped receipt indicator, controlled reason and status, never a wire response", () => {
  const raw = { ...fixture, status: "unsupported_state", reason: "private transport failure",
    notificationId: id, plan: { secret: "private plan" }, log: "private URL" };
  const row = attempt.parse(raw);
  expect(row).toMatchObject({ status: "unverified", reason: "other", notified: true });
  expect(JSON.stringify(row)).not.toMatch(/unsupported_state|private|notificationId|plan/);
  expect(attempt.parse({ ...fixture, reason: "constructor" }).reason).toBe("other");
  expect(attempt.parse(fixture).notified).toBe(false);
  expect(attempt.safeParse({ ...fixture, externalDelivery: true }).success).toBe(false);
});

it("requires an eligible latest read failure, not simply a retry status", () => {
  for (const reason of ["provider_read_failed", "read_transport_failure"]) {
    expect(operations(mapped({ reason }))).toMatchObject({ retry: true, plan: false, review: false });
  }
  for (const item of [{ status: "read" }, { status: "failed" }, { retryAllowed: false }, { reason: "provider_rate_limit" },
    { reason: "write_ack_unknown" }, { reason: "provider_response_invalid" }, { mappingId: null }]) {
    expect(operations(mapped(item)).retry).toBe(false);
  }
});

it("never offers a second launch or deletion on unknown writes, even if an inconsistent payload allows it", () => {
  for (const status of ["unknown", "future", "processing"]) {
    const row = mapped({ status }, { canPlan: true, canReview: true });
    expect(operations(row)).toMatchObject({ plan: false, review: false, retry: false, remove: false });
  }
  const waiting = mapped({ status: "awaiting_external", reason: "reviewed_read_only" }, { canPlan: true });
  expect(pending(waiting.latestAttempt!)).toBe(true);
  expect(operations(waiting).plan).toBe(false);
});

it("keeps conflict separate from HTTP success, and requires the server to re-enable the plan after review", () => {
  const conflict = { status: "conflict", reason: "local_revision_changed", retryAllowed: false };
  const before = mapped(conflict, { canReview: true });
  expect(before.latestAttempt?.reason).toBe("localChanged");
  expect(operations(before)).toMatchObject({ plan: false, review: true, retry: false });
  expect(operations({ ...before, canPlan: true })).toMatchObject({ plan: true, reviewed: true, review: false });
  expect(attempt.parse({ ...fixture, reason: "superseded_plan" }).reason).toBe("superseded");
  expect(attempt.parse({ ...fixture, reason: "connection_revision_changed" }).reason).toBe("revision");
});

it("binds the latest attempt to the right mapping even when it no longer fits in visible history", () => {
  expect(detail.parse({ ...connection, history: [] }).mappings[0]?.latestAttempt?.id).toBe(id);
  expect(detail.safeParse({ ...connection, mappings: [{ ...mapping, id: localId }] }).success).toBe(false);
  expect(detail.safeParse({ ...connection, mappings: [{ ...mapping, latestAttempt: undefined }] }).success).toBe(false);
});

it("accepts only typed reviewed plans, never a caller-supplied transport, URL, write or approval", () => {
  const body = { action: "attempt", mappingId, eventId, expectedRevision: 1, retryOf: id };
  expect(mutation.safeParse(body).success).toBe(true);
  for (const item of [{ retryOf: "invalid" }, { eventId: "invalid" }, { expectedRevision: 0 }, { write: true },
    { transport: {} }, { url: "https://example.invalid/" }, { retryAllowed: true }]) {
    expect(mutation.safeParse({ ...body, ...item }).success).toBe(false);
  }
  expect(mutation.safeParse({ action: "setup", target: "https://example.invalid/" }).success).toBe(false);
});

it("keeps localized actions, reasons and connection states in both languages", () => {
  for (const group of ["status", "reason", "error", "state", "required", "name"] as const) {
    expect(Object.keys(ru.sync[group]).sort()).toEqual(Object.keys(ky.sync[group]).sort());
  }
  for (const dict of [ru.sync, ky.sync]) {
    expect(dict.status.read).not.toContain("read");
    expect(dict.reason.uncertain).not.toContain("unknown");
    expect(dict.confirmRead).not.toEqual(dict.reviewRead);
  }
});

import { z } from "zod";

export const provider = z.enum(["google_calendar", "google_sheets", "bitrix24", "amocrm", "altegio", "medical", "webhook", "external_rest"]);
export type Provider = z.infer<typeof provider>;
const entity = z.enum(["lead", "appointment"]);
const iso = z.iso.datetime({ offset: true });
const target = z.string().regex(/^[A-Za-z0-9_@.+-]{1,120}$/);
const remoteId = z.string().regex(/^[A-Za-z0-9_.@-]{1,120}$/);
const remoteVersion = z.string().max(140);
const revision = z.number().int().positive();

export const card = z.object({
  provider, entity, target: z.union([target, z.literal("")]),
  state: z.enum(["not_configured", "prepared", "disconnected"]),
  revision: z.number().int().nonnegative(), verified: z.literal(false), externalDelivery: z.literal(false),
});
export const catalog = z.object({ items: z.array(card).max(provider.options.length) })
  .refine(x => new Set(x.items.map(c => c.provider)).size === x.items.length);
export type Card = z.infer<typeof card>;
export const sources = z.object({ items: z.array(z.object({ id: z.uuid(), label: z.string().max(800) })).max(100) });
export type Source = z.infer<typeof sources>["items"][number];

// Only controlled UI keys cross the Next action boundary. Do not forward arbitrary
// provider replies, URLs, wire_preview, or strings from a newer backend to the browser.
const reasons = {
  no_approved_test_connection: "connection", reviewed_read_only: "reviewedRead",
  local_revision_changed: "localChanged", remote_version_changed: "remoteChanged",
  mapping_changed_after_read: "mappingChanged", connection_changed_after_read: "mappingChanged",
  superseded_plan: "superseded", connection_revision_changed: "revision",
  mapping_reviewed: "reviewed", operator_disconnected: "disconnected", mapping_removed: "removed",
  provider_read_failed: "readFailed", read_transport_failure: "readFailed",
  provider_response_invalid: "invalidResponse", spreadsheet_response_invalid: "invalidResponse",
  provider_rate_limit: "limited", provider_auth_or_scope: "permissions",
  authorized_transport_required: "permissions", official_provider_not_authorized: "permissions",
  write_not_approved: "writeDenied", provider_atomic_precondition_unavailable: "writeDenied",
  provider_rejected: "rejected", remote_resource_mismatch: "mismatch", remote_mapping_marker_mismatch: "mismatch",
  remote_missing: "missing", remote_deleted_or_cursor_gone: "missing",
  spreadsheet_row_missing_or_ambiguous: "ambiguous", explicit_bounded_sheet_range_required: "range",
  spreadsheet_mapping_invalid: "mapping", crm_target_invalid: "mapping", crm_resource_invalid: "mapping",
  calendar_resource_invalid: "mapping", calendar_mapping_invalid: "mapping", prepared_operation_mismatch: "mapping",
  approved_etag_required: "version", provider_etag_missing: "version", crm_revision_unavailable: "version",
  calendar_event_outside_private_test_scope: "privateCalendar", calendar_time_interval_invalid: "interval",
  remote_time_interval_unsupported: "interval", write_ack_unknown: "uncertain", write_confirmation_incomplete: "uncertain",
  remote_snapshot_read: "snapshot", stable_row_snapshot_read: "snapshot", mapped_crm_resource_read: "snapshot",
  remote_already_matches: "matches", calendar_patch_acknowledged: "acknowledged",
} as const;
export const attempt = z.object({
  id: z.uuid(), eventId: z.uuid(), mappingId: z.uuid().nullable(),
  status: z.enum(["awaiting_external", "processing", "conflict", "retry", "read", "unknown", "blocked", "cancelled",
    "updated", "unchanged", "failed", "error", "unverified"]).catch("unverified"),
  reason: z.string().transform(value => Object.hasOwn(reasons, value) ? reasons[value as keyof typeof reasons] : "other" as const),
  notificationId: z.uuid().nullish(),
  createdAt: iso, finishedAt: iso.nullable(), externalDelivery: z.literal(false), retryAllowed: z.boolean(),
}).transform(({ notificationId, ...row }) => ({ ...row, notified: !!notificationId }));
export type Attempt = z.infer<typeof attempt>;
export const mapping = z.object({ id: z.uuid(), entity, localId: z.uuid(), remoteId, remoteVersion });
export const detail = card.extend({
  mappings: z.array(mapping.extend({
    latestAttempt: attempt.nullable(), canReview: z.boolean(), canPlan: z.boolean(),
  }).refine(m => !m.latestAttempt || m.latestAttempt.mappingId === m.id)).max(100),
  history: z.array(attempt).max(60),
}).refine(d => d.state !== "not_configured" && d.revision > 0 && d.mappings.every(m => m.entity === d.entity));
export type Detail = z.infer<typeof detail>;
export type Mapping = Detail["mappings"][number];

export const mutation = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("setup"), target }),
  z.strictObject({ action: z.literal("disconnect") }),
  z.strictObject({ action: z.literal("map"), localId: z.uuid(), remoteId }),
  z.strictObject({ action: z.literal("unmap"), mappingId: z.uuid() }),
  z.strictObject({ action: z.literal("review"), mappingId: z.uuid(), expectedRevision: revision, remoteVersion }),
  z.strictObject({ action: z.literal("attempt"), mappingId: z.uuid(), expectedRevision: revision, eventId: z.uuid(), retryOf: z.uuid().optional() }),
]);
export type Mutation = z.infer<typeof mutation>;
export type Problem = "denied" | "session" | "missing" | "changed" | "invalid" | "rate" | "unavailable" | "uncertain";
export type Outcome<T> = { ok: true; data: T } | { ok: false; error: Problem };

export function pending(row: Attempt) {
  return row.status === "processing" || row.status === "awaiting_external";
}
export function operations(m: Mapping) {
  const a = m.latestAttempt;
  const manual = a?.status === "unknown" || a?.status === "unverified";
  const waiting = !!a && pending(a);
  const reviewed = m.canPlan && !!a && ["conflict", "retry", "failed", "error", "blocked"].includes(a.status);
  const retry = a?.status === "retry" && a.reason === "readFailed" && a.retryAllowed && a.mappingId === m.id;
  return {
    manual, reviewed, retry, plan: m.canPlan && !manual && !waiting && !retry,
    review: m.canReview && !manual && a?.status !== "processing" && !retry && !reviewed,
    remove: !manual && a?.status !== "processing",
  };
}

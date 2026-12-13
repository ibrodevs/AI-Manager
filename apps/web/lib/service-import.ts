import { z } from "zod";

// The shared document reader returns the entire worksheet. The import wizard
// needs only its column labels until the user selects a mapping.
export const csvColumns = z.object({
  format: z.literal("csv"), status: z.literal("ready"),
  rows: z.array(z.array(z.string().max(2000)).max(40)).min(2).max(301),
}).transform(({ rows }) => rows[0]!.map(label => label.trim().slice(0, 100)))
  .refine(labels => labels.filter(Boolean).length >= 2);

const column = z.string().regex(/^(?:[0-9]|[123][0-9])$/);
export const mapping = z.strictObject({
  name: column, price: column, duration: z.union([column, z.literal("")]),
}).refine(({ name, price, duration }) => name !== price && name !== duration && price !== duration);
export type Mapping = z.infer<typeof mapping>;

const iso = z.iso.datetime({ offset: true });
const currency = z.string().regex(/^[A-Z]{3}$/);
const count = z.number().int().min(1).max(300);
const item = z.strictObject({
  row: z.number().int().min(2).max(301), name: z.string().trim().min(1).max(120),
  priceMin: z.number().int().min(0).max(10_000_000_000),
  durationMin: z.number().int().min(1).max(1440).nullable(),
});
export const token = z.string().min(1).max(512);
export const preview = z.strictObject({
  currency, count, previewToken: token, expiresAt: iso, items: z.array(item).min(1).max(300),
}).refine(row => row.items.length === row.count && row.items.every((item, i) => i === 0 || row.items[i - 1]!.row < item.row));
export type ServicePreview = z.infer<typeof preview>;

const failures = ["duplicate_name", "catalogue_limit", "catalogue_conflict", "currency_changed", "preview_invalid"] as const;
export const importJob = z.strictObject({
  id: z.uuid(), status: z.enum(["queued", "ready", "failed", "expired", "cancelled"]),
  currency, count, createdCount: z.number().int().min(0).max(300),
  createdAt: iso, expiresAt: iso, completedAt: iso.nullable(),
  errorCode: z.enum(["", ...failures, "expired", "cancelled", "access_changed"]),
}).refine(job => {
  if (job.status === "ready") return job.completedAt !== null && job.createdCount === job.count && !job.errorCode;
  if (job.createdCount !== 0) return false;
  if (job.status === "queued") return job.completedAt === null && !job.errorCode;
  if (job.status === "expired") return job.errorCode === "expired";
  if (job.status === "cancelled") return job.errorCode === "cancelled" || job.errorCode === "access_changed";
  return failures.some(code => code === job.errorCode);
});
export type ImportJob = z.infer<typeof importJob>;
export const importList = z.strictObject({ items: z.array(importJob).max(10) });
export const invalidInput = z.enum(["unsupported_file", "invalid_csv", "invalid_mapping", "invalid_row", "duplicate_row", "invalid"]);
export const conflict = z.enum(["duplicate_name", "catalogue_limit", "import_limit", "service_import_conflict", "already_imported"]);
export type ImportError = z.infer<typeof invalidInput> | z.infer<typeof conflict> | "service_preview_expired" |
  "session" | "denied" | "missing" | "rate" | "unavailable" | "uncertain" | "cancelUnknown";
export type Outcome<T> = { ok: true; data: T } | { ok: false; reason: ImportError };

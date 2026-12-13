import { z } from "zod";

export const MAX_REPORT_BYTES = 2 * 1024 * 1024;
export const REPORTS = "/api/platform-management/analytics/exports";
export const reportMime = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;
export type ReportFormat = keyof typeof reportMime;
const format = z.enum(["csv", "xlsx"]);
const time = z.iso.datetime({ offset: true });
const filters = z.strictObject({
  from: z.iso.date(), to: z.iso.date(), branch: z.uuid().nullable(), employee: z.uuid().nullable(),
});

export const reportRequest = filters.partial().extend({ requestId: z.uuid(), fileType: format });
export const reportJob = z.strictObject({
  id: z.uuid(), status: z.enum(["queued", "ready", "failed", "expired", "cancelled"]),
  fileType: format, filters, timezone: z.string().min(1).max(80),
  createdAt: time, expiresAt: time, completedAt: time.nullable(),
  size: z.number().int().min(0).max(MAX_REPORT_BYTES),
}).refine(job => job.status === "ready" ? job.size > 0 && job.completedAt !== null : job.size === 0);
export const reportList = z.strictObject({ items: z.array(reportJob).max(10) });
export type ReportJob = z.infer<typeof reportJob>;

export function reportOperation(method: string, parts: string[]) {
  if (parts.length === 0) return method === "POST" ? "create" : method === "GET" ? "list" : null;
  if (!z.uuid().safeParse(parts[0]).success) return null;
  if (parts.length === 1) return method === "DELETE" ? "discard" : method === "GET" ? "status" : null;
  return parts.length === 2 && parts[1] === "file" && method === "GET" ? "file" : null;
}

export function mimeOf(response: Request | Response) {
  return response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
}

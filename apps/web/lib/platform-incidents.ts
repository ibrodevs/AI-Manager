import { z } from "zod";

export const components = ["web", "api", "database", "worker", "integrations"] as const;
export const severities = ["low", "medium", "high", "critical"] as const;
export const statuses = ["open", "in_progress", "resolved"] as const;

const natural = z.number().int().nonnegative();
const time = z.iso.datetime({ offset: true });
const signalKey = z.string().regex(/^(INC|OPS)-[0-9]{4,12}$/);
const component = z.enum(components);
const severity = z.enum(severities);
const status = z.enum(statuses);

// The platform journal contains no tenant IDs, provider payloads or audit reasons.
export const counters = z.object({
  open: natural, inProgress: natural, resolved: natural, total: natural,
}).refine(c => c.open + c.inProgress + c.resolved === c.total);
export type Counters = z.infer<typeof counters>;

export const incident = z.object({
  id: z.uuid(), signalKey, component, severity, status,
  version: z.number().int().min(1).max(3), createdAt: time, updatedAt: time, resolvedAt: time.nullable(),
}).refine(row => statuses[row.version - 1] === row.status && (row.status === "resolved") === !!row.resolvedAt);
export type Incident = z.infer<typeof incident>;
export const pageResult = z.object({
  items: z.array(incident).max(50), total: natural, nextOffset: natural.nullable(),
  counters, canManage: z.boolean(),
});
export type IncidentPage = z.infer<typeof pageResult>;
export const createdResult = z.object({ incident, replayed: z.boolean() });
export const reason = z.string().trim().regex(/^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9 ./_:—-]{7,149}$/);
export const registration = z.object({ signalKey, component, severity, reason });
export const transition = z.object({
  status: z.enum(["in_progress", "resolved"]), version: z.number().int().min(1).max(2), reason,
});

export function incidentRoute(method: string, parts: readonly string[]) {
  return parts[0] === "incidents" && (
    (parts.length === 1 && (method === "GET" || method === "POST")) ||
    (parts.length === 2 && method === "PATCH" && z.uuid().safeParse(parts[1]).success)
  );
}

import "server-only";
import { djangoFetch } from "./django";
import type { Query } from "./business-crm-types";

export function crmFetch<T>(path: string, method = "GET", payload?: unknown) {
  return djangoFetch<T>(`/business/crm/${path}`, {
    method, passDetail: true,
    body: payload instanceof FormData ? payload : payload === undefined ? undefined : JSON.stringify(payload),
  });
}
export function crmQuery(query: Query) {
  const params = new URLSearchParams();
  for (const key of ["search", "source", "tag", "status", "priority", "assigneeId", "offset", "archived"] as const) {
    const value = query[key];
    if (typeof value === "string" && value) {
      const remapped = key === "status" ? ({ waiting: "awaiting_reply", won: "closed", lost: "cancelled" } as Record<string, string>)[value] || value : value;
      params.set(key, remapped.slice(0, 100));
    }
  }
  params.set("limit", "25");
  return params.toString();
}


export function validCRMId(value?: string): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

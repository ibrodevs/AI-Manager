"use server";

import { z } from "zod";
import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import type { Entry } from "./knowledge-business-types";

const uuid = z.uuid();
const kind = z.enum(["document", "dialogue"]);
const entry = z.object({
  id: uuid, kind, title: z.string(), category: z.string(), tags: z.array(z.string()),
  body: z.string(), assistantAllowed: z.boolean(), archived: z.literal(false),
  sourceName: z.string(), sourceKind: z.enum(["pdf", "docx", "xlsx", "txt", "csv"]),
  updatedAt: z.iso.datetime({ offset: true }), promotionPeriod: z.null(),
  status: z.enum(["queued", "ready", "failed", "expired", "cancelled"]),
}).refine(row => row.status === "ready" ? !!row.body.trim() : !row.body && !row.assistantAllowed);
type Outcome = { ok: true; data: Entry } | { ok: false; reason: string };

function unavailable(error: unknown, write = false): Outcome {
  if (error instanceof DjangoError) {
    if (error.status === 401 || error.status === 403) return { ok: false, reason: "forbidden" };
    if (error.status === 404) return { ok: false, reason: write ? "service" : "missing" };
    if (error.status === 409) return { ok: false, reason: "conflict" };
    if (error.code === "knowledge_storage_unavailable") return { ok: false, reason: "service" };
  }
  return { ok: false, reason: write ? "unconfirmed" : "unknown" };
}

// Pin this operation to the company that rendered the form. The Django
// membership/permission check is authoritative, including on an idempotent retry.
export async function enqueueKnowledgeFile(companyId: string, data: FormData): Promise<Outcome> {
  if (!isDjango || !uuid.safeParse(companyId).success) return { ok: false, reason: "forbidden" };
  if (!(data instanceof FormData)) return { ok: false, reason: "invalidFile" };
  const file = data.get("file");
  const mode = kind.safeParse(data.get("kind"));
  const request = uuid.safeParse(data.get("requestId"));
  if (!(file instanceof File) || !file.size || file.size > 1_800_000 || file.name.length > 160 ||
      !/\.(pdf|docx|txt|csv|xlsx)$/i.test(file.name) || !mode.success || !request.success) {
    return { ok: false, reason: "invalidFile" };
  }
  const body = new FormData();
  body.set("file", file);
  body.set("kind", mode.data);
  body.set("requestId", request.data);
  try {
    const raw = await djangoFetch("/business/knowledge/documents/upload/?background=1", { method: "POST", companyId, body });
    const result = entry.safeParse(raw);
    if (!result.success || result.data.kind !== mode.data || result.data.sourceKind !== file.name.split(".").pop()?.toLowerCase()) {
      return { ok: false, reason: "unconfirmed" };
    }
    return { ok: true, data: result.data };
  } catch (error) { return unavailable(error, true); }
}

export async function checkKnowledgeFile(companyId: string, id: string): Promise<Outcome> {
  if (!isDjango || !uuid.safeParse(companyId).success || !uuid.safeParse(id).success) return { ok: false, reason: "forbidden" };
  try {
    const raw = await djangoFetch("/business/knowledge/entries/?id=" + id, { companyId });
    const result = z.object({ items: z.array(entry).max(1), count: z.number().int(), page: z.literal(1), next: z.null() }).safeParse(raw);
    if (!result.success || result.data.items.length !== result.data.count) return { ok: false, reason: "unknown" };
    const item = result.data.items[0];
    if (!item) return { ok: false, reason: "missing" };
    if (item.id !== id) return { ok: false, reason: "unknown" };
    return { ok: true, data: item };
  } catch (error) { return unavailable(error); }
}

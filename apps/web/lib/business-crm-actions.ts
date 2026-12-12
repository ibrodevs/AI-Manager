"use server";
import { revalidatePath } from "next/cache";
import { DjangoError } from "./django";
import { crmFetch, crmQuery } from "./business-crm";
import type { Contact, Lead, CRMStage, CRMTransitions, Query } from "./business-crm-types";

function identifier(value: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) throw new DjangoError("Некорректный идентификатор.", 400);
  return value;
}
function opt(resource: "contacts" | "leads") {
  if (resource !== "contacts" && resource !== "leads") throw new DjangoError("Некорректный раздел.", 400);
  return resource;
}
async function withResult<T>(f: () => Promise<T>, refresh?: boolean) {
  try {
    const data = await f();
    if (refresh) { revalidatePath("/app/contacts"); revalidatePath("/app/leads"); }
    return { ok: true as const, data };
  } catch (e) {
    return { ok: false as const, error: e instanceof DjangoError ? e.message : "Не удалось выполнить действие." };
  }
}
export async function saveCRMContact(id: string | null, data: Record<string, unknown>) {
  return withResult(() => crmFetch<Contact>(id ? `contacts/${identifier(id)}/` : "contacts/", id ? "PATCH" : "POST", data), true);
}
export async function archiveCRMContact(id: string) {
  return withResult(() => crmFetch<void>(`contacts/${identifier(id)}/`, "DELETE"), true);
}
export async function saveCRMLead(id: string | null, data: Record<string, unknown>) {
  return withResult(() => crmFetch<Lead>(id ? `leads/${identifier(id)}/` : "leads/", id ? "PATCH" : "POST", data), true);
}
export async function crmComment(resource: "contacts" | "leads", id: string, text: string) {
  return withResult(() => crmFetch(`${opt(resource)}/${identifier(id)}/comments/`, "POST", { text }), true);
}
export async function crmAddFile(id: string, data: FormData) {
  return withResult(() => crmFetch(`leads/${identifier(id)}/files/`, "POST", data), true);
}
export async function crmExport(resource: "contacts" | "leads", q: Query) {
  return withResult(() => crmFetch<{ csv: string }>(`${opt(resource)}/export/?${crmQuery(q)}`));
}
export async function crmImportPreview(csv: string) {
  return withResult(() => crmFetch<{ valid: number; errors: {row: number; message: string}[]; confirmation: string | null }>(
    "contacts/import-preview/", "POST", { csv },
  ));
}
export async function crmImport(csv: string, confirmation: string) {
  return withResult(() => crmFetch<{ imported: number }>("contacts/import/", "POST", { csv, confirmation }), true);
}
export async function crmMergePreview(primaryId: string, duplicateId: string) {
  return withResult(() => crmFetch<{primary: Contact; duplicate: Contact; moves: Record<string, number>; confirmation: string }>(
    "contacts/merge-preview/", "POST", { primaryId: identifier(primaryId), duplicateId: identifier(duplicateId) },
  ));
}
export async function crmMerge(confirmation: string) {
  return withResult(() => crmFetch<Contact>("contacts/merge/", "POST", { confirmation }), true);
}
export async function crmSetWorkflow(labels: Record<CRMStage, string>, transitions: CRMTransitions) {
  return withResult(() => crmFetch("statuses/", "PATCH", { labels, transitions }), true);
}

export async function crmFindDuplicates(search: string) {
  return withResult(() => crmFetch<{ results: Contact[] }>("contacts/duplicates/?"+crmQuery({ search })));
}

export async function restoreCRMContact(id: string) {
  return withResult(() => crmFetch<Contact>(`contacts/${identifier(id)}/restore/`, "POST", {}), true);
}

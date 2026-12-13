"use server";

import { z } from "zod";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { djangoFetch, DjangoError } from "@/lib/django";
import { isDjango } from "@/lib/env";
import {
  csvColumns, xlsxColumns, serviceFile, mapping, preview, token, importJob, importList, invalidInput, conflict,
  type ImportError, type Outcome, type ImportJob, type ServicePreview,
} from "./service-import";

const root = "/business/knowledge/services/imports/";
const fail = (reason: ImportError) => ({ ok: false as const, reason });
function error(e: unknown, fallback: ImportError) {
  if (!(e instanceof DjangoError)) return fail(fallback);
  switch (e.status) {
    case 400: return fail(invalidInput.safeParse(e.code).data ?? "invalid");
    case 401: return fail("session");
    case 403: return fail("denied");
    case 404: return fail("missing");
    case 409: return fail(conflict.safeParse(e.code).data ?? "service_import_conflict");
    case 410: return fail("service_preview_expired");
    case 429: return fail("rate");
    default: return fail(fallback);
  }
}

async function within<T>(scope: string, work: (companyId: string) => Promise<Outcome<T>>, fallback: ImportError = "unavailable"): Promise<Outcome<T>> {
  try {
    if (!isDjango) return fail("unavailable");
    const session = await getSession();
    if (!session) return fail("session");
    const { companyId, member } = session;
    if (session.supportMode || scope !== companyId + ":" + member.id || !can(member.role, "edit_questionnaire", member.permissions)) {
      return fail("denied");
    }
    return await work(companyId);
  } catch (e) { return error(e, fallback); }
}

type Upload = { body: FormData; kind: "csv" | "xlsx" };
async function upload(data: FormData, step: "headers" | "preview" | "confirm"): Promise<Outcome<Upload>> {
  if (!(data instanceof FormData)) return fail("invalid");
  const file = data.get("file");
  if (!(file instanceof File)) return fail("unsupported_file");
  const kind = serviceFile(file);
  if (!kind.ok) return kind;
  if (kind.data === "csv") {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (!text.trim() || Array.from(text).length > 40_000) return fail("invalid_csv");
    } catch { return fail("invalid_csv"); }
  }

  const body = new FormData();
  body.set("file", file);
  if (step === "headers") return { ok: true, data: { body, kind: kind.data } };
  const id = z.uuid().safeParse(data.get("requestId"));
  const columns = mapping.safeParse({ name: data.get("name"), price: data.get("price"), duration: data.get("duration") ?? "" });
  if (!id.success || !columns.success) return fail("invalid_mapping");
  body.set("requestId", id.data);
  for (const [key, value] of Object.entries(columns.data)) if (value !== "") body.set(key, value);
  if (step === "confirm") {
    const signed = token.safeParse(data.get("previewToken"));
    if (data.get("confirm") !== "true" || !signed.success) return fail("invalid");
    body.set("confirm", "true");
    body.set("previewToken", signed.data);
  }
  return { ok: true, data: { body, kind: kind.data } };
}

export async function readServiceColumns(scope: string, data: FormData) {
  return within<string[]>(scope, async companyId => {
    const input = await upload(data, "headers");
    if (!input.ok) return input;
    if (input.data.kind === "xlsx") {
      const source = await djangoFetch(root + "columns/", { method: "POST", body: input.data.body, companyId });
      const labels = xlsxColumns.safeParse(source);
      return labels.success ? { ok: true, data: labels.data } : fail("invalid_xlsx");
    }
    const source = await djangoFetch("/business/knowledge/documents/preview/", { method: "POST", body: input.data.body, companyId });
    const columns = csvColumns.safeParse(source);
    return columns.success ? { ok: true, data: columns.data } : fail("invalid_csv");
  });
}

export async function previewServices(scope: string, data: FormData) {
  return within<ServicePreview>(scope, async companyId => {
    const input = await upload(data, "preview");
    if (!input.ok) return input;
    const verified = preview.safeParse(await djangoFetch(root + "preview/", { method: "POST", body: input.data.body, companyId }));
    return verified.success ? { ok: true, data: verified.data } : fail("unavailable");
  });
}

export async function confirmServices(scope: string, data: FormData) {
  return within<ImportJob>(scope, async companyId => {
    const input = await upload(data, "confirm");
    if (!input.ok) return input;
    const job = importJob.safeParse(await djangoFetch(root, { method: "POST", body: input.data.body, companyId }));
    return job.success ? { ok: true, data: job.data } : fail("uncertain");
  }, "uncertain");
}

export async function listServiceImports(scope: string) {
  return within<ImportJob[]>(scope, async companyId => {
    const list = importList.safeParse(await djangoFetch(root, { companyId }));
    return list.success ? { ok: true, data: list.data.items } : fail("unavailable");
  });
}

async function readJob(companyId: string, id: string): Promise<Outcome<ImportJob>> {
  const job = importJob.safeParse(await djangoFetch(root + id + "/", { companyId }));
  return job.success && job.data.id === id ? { ok: true, data: job.data } : fail("unavailable");
}

export async function checkServiceImport(scope: string, id: string) {
  if (!z.uuid().safeParse(id).success) return fail("missing");
  return within<ImportJob>(scope, companyId => readJob(companyId, id));
}

export async function cancelServiceImport(scope: string, id: string) {
  if (!z.uuid().safeParse(id).success) return fail("missing");
  return within<ImportJob>(scope, async companyId => {
    const result = await djangoFetch(root + id + "/", { method: "DELETE", companyId });
    if (result !== undefined) return fail("cancelUnknown");
    // A job might have expired before the cancellation reached Django.
    return readJob(companyId, id);
  }, "cancelUnknown");
}

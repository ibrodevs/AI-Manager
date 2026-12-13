"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { DjangoError } from "./django";
import { isDjango } from "./env";
import { getOrgCompany, orgFetch } from "./organization";
import type { CompanyFields, OrgBranch, OrgCompany, OrgInvitation, OrgMember, OrgResult } from "./organization-types";

function identifier(value: string) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) throw new DjangoError("Недопустимый идентификатор.", 400);
  return value;
}
function inviteToken(value: string) {
  if (typeof value !== "string" || !/^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.)?[a-zA-Z0-9_-]{24,300}$/i.test(value)) throw new DjangoError("Недействительная или просроченная ссылка.", 400);
  return value;
}
async function result<T>(fn: () => Promise<T>): Promise<OrgResult<T>> {
  if (!isDjango) return { ok: false, error: "Этот раздел доступен только с сервером Django.", status: 404 };
  try { return { ok: true, data: await fn() }; }
  catch (e) { return { ok: false, error: e instanceof DjangoError ? e.message : "Не удалось выполнить действие.", status: e instanceof DjangoError ? e.status : 500 }; }
}
function refresh() {
  revalidatePath("/workspaces");
  revalidatePath("/app", "layout");
}
async function remember(companyId: string) {
  // This cookie selects a validated tenant; it never conveys permissions.
  (await cookies()).set("company", identifier(companyId), { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30 });
}
export async function selectOrganization(companyId: string, ownerOnly = false) {
  return result(async () => {
    const company = await getOrgCompany(identifier(companyId));
    if (company.archivedAt) throw new DjangoError("Компания в архиве. Сначала восстановите её.", 409);
    if (ownerOnly && company.role !== "owner") throw new DjangoError("Для переноса выберите компанию, которой вы владеете.", 403);
    await remember(company.id);
    if (!ownerOnly) refresh();
    return company;
  });
}
export async function saveOrganization(company: CompanyFields, companyId: string | null) {
  return result(async () => {
    const updated = await orgFetch<OrgCompany>(companyId === null ? "companies/" : "company/", {
      method: companyId === null ? "POST" : "PATCH", companyId: companyId === null ? null : identifier(companyId), payload: company,
    });
    if (companyId === null) await remember(updated.id);
    refresh();
    return updated;
  });
}
export async function archiveOrganization(companyId: string, restore: boolean) {
  return result(async () => {
    await orgFetch(`company/${restore ? "restore" : "archive"}/`, { method: "POST", companyId: identifier(companyId), payload: {} });
    const jar = await cookies();
    if (!restore && jar.get("company")?.value === companyId) jar.delete("company");
    refresh();
  });
}
export async function requestOrganizationDeletion(companyId: string) {
  return result(async () => {
    const request = await orgFetch<{ status: string; requestedAt: string }>("company/deletion-request/", { method: "POST", companyId: identifier(companyId), payload: {} });
    refresh();
    return request;
  });
}
export async function updateOrganizationLogo(companyId: string, form: FormData | null) {
  return result(async () => {
    if (form) {
      const logo = form.get("logo");
      if (!(logo instanceof File) || !logo.size || logo.size > 1024 * 1024 || !["image/png", "image/jpeg"].includes(logo.type)) {
        throw new DjangoError("Выберите PNG или JPEG размером до 1 МБ.", 400);
      }
      // Never forward untrusted additional parts.
      const upload = new FormData();
      upload.set("logo", logo);
      await orgFetch("company/logo/", { method: "POST", companyId: identifier(companyId), payload: upload });
    } else {
      await orgFetch("company/logo/", { method: "DELETE", companyId: identifier(companyId) });
    }
    refresh();
  });
}
export async function saveOrganizationBranch(companyId: string, id: string | null, payload: Omit<OrgBranch, "id" | "archivedAt">) {
  return result(async () => {
    const branch = await orgFetch<OrgBranch>(id ? `branches/${identifier(id)}/` : "branches/", { method: id ? "PATCH" : "POST", companyId: identifier(companyId), payload });
    refresh();
    return branch;
  });
}
export async function archiveOrganizationBranch(companyId: string, id: string) {
  return result(async () => { await orgFetch(`branches/${identifier(id)}/`, { method: "DELETE", companyId: identifier(companyId) }); refresh(); });
}
export async function restoreOrganizationBranch(companyId: string, id: string) {
  return result(async () => {
    const branch = await orgFetch<OrgBranch>(`branches/${identifier(id)}/restore/`, { method: "POST", companyId: identifier(companyId) });
    refresh();
    return branch;
  });
}
export async function organizationBranchAnalytics(companyId: string, id: string) {
  return result(() => orgFetch<Record<string, unknown>>(`branches/${identifier(id)}/analytics/`, { companyId: identifier(companyId) }));
}
export async function saveOrganizationMember(companyId: string, id: string, payload: Partial<Pick<OrgMember, "role" | "permissions" | "branchIds" | "serviceIds" | "hours" | "transferPhone" | "displayName">> & {active?: boolean}) {
  return result(async () => { const member = await orgFetch<OrgMember>(`members/${identifier(id)}/`, { method: "PATCH", companyId: identifier(companyId), payload }); refresh(); return member; });
}
export async function removeOrganizationMember(companyId: string, id: string) {
  return result(async () => { await orgFetch(`members/${identifier(id)}/`, { method: "DELETE", companyId: identifier(companyId) }); refresh(); });
}
export async function createOrganizationInvitation(companyId: string, payload: { email: string; role: OrgInvitation["role"]; branchIds: string[]; delivery?: "manual" | "email" }) {
  return result(async () => { const invite = await orgFetch<OrgInvitation>("invitations/", { method: "POST", companyId: identifier(companyId), payload }); refresh(); return invite; });
}
export async function revokeOrganizationInvitation(companyId: string, id: string) {
  return result(async () => { await orgFetch(`invitations/${identifier(id)}/`, { method: "DELETE", companyId: identifier(companyId) }); refresh(); });
}
export async function acceptOrganizationInvitation(token: string) {
  return result(async () => {
    const accepted = await orgFetch<{ companyId?: string }>("invitations/accept/", { method: "POST", companyId: null, payload: { token: inviteToken(token) } });
    if (accepted.companyId) await remember(accepted.companyId);
    refresh();
    return accepted;
  });
}
export async function startOrganizationTransfer(companyId: string, memberId: string) {
  return result(async () => {
    const transfer = await orgFetch<{ pending: boolean }>("ownership-transfer/", { method: "POST", companyId: identifier(companyId), payload: { memberId: identifier(memberId) } });
    refresh();
    return transfer;
  });
}
export async function confirmOrganizationTransfer(companyId: string, token: string) {
  return result(async () => {
    const transfer = await orgFetch<{ transferred: boolean; reauthenticationRequired: boolean }>("ownership-transfer/confirm/", { method: "POST", companyId: identifier(companyId), payload: { token: inviteToken(token) } });
    refresh();
    return transfer;
  });
}

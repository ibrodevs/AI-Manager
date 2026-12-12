import "server-only";
import { djangoFetch } from "./django";
import type { OrgAudit, OrgBranch, OrgCompany, OrgInvitation, OrgMember, OrgOptions, Page } from "./organization-types";

export function orgFetch<T>(path: string, input: { method?: string; payload?: unknown; companyId?: string | null; query?: URLSearchParams } = {}) {
  const { method, payload, companyId, query } = input;
  return djangoFetch<T>(`/org/${path}${query ? `?${query}` : ""}`, {
    method, companyId, passDetail: true,
    body: payload instanceof FormData ? payload : payload === undefined ? undefined : JSON.stringify(payload),
  });
}

export function pageQuery(search?: string, offset = 0) {
  const q = new URLSearchParams({ limit: "20", offset: String(Math.min(Math.max(Number.isSafeInteger(offset) ? offset : 0, 0), 1_000_000)) });
  if (search?.trim()) q.set("search", search.trim().slice(0, 100));
  return q;
}

export const getOrgCompanies = (search?: string, offset?: number) => orgFetch<Page<OrgCompany>>("companies/", { companyId: null, query: pageQuery(search, offset) });
export const getOrgCompany = (companyId?: string) => orgFetch<OrgCompany>("company/", { companyId });
export function getOrgBranches(search?: string, offset?: number, includeArchived?: boolean) {
  const query = pageQuery(search, offset);
  if (includeArchived) query.set("includeArchived", "1");
  return orgFetch<Page<OrgBranch>>("branches/", { query });
}
export const getOrgMembers = (search?: string, offset?: number) => orgFetch<Page<OrgMember>>("members/", { query: pageQuery(search, offset) });
export const getOrgInvitations = (search?: string, offset?: number) => orgFetch<Page<OrgInvitation>>("invitations/", { query: pageQuery(search, offset) });
export const getOrgAudit = (search?: string, offset?: number) => orgFetch<Page<OrgAudit>>("audit/", { query: pageQuery(search, offset) });
export const getOrgOptions = () => orgFetch<OrgOptions>("options/");

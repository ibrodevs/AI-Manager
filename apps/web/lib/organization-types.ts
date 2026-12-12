import type { MemberRole } from "@all/types";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Hours = Partial<Record<(typeof DAYS)[number], { start: string; end: string }[]>>;
export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export interface CompanyFields {
  name: string; sphere: string; timezone: string; currency: string; country: string;
  contactEmail: string; contactPhone: string; hours: Hours; settings: Record<string, unknown>;
}
export interface OrgCompany extends CompanyFields {
  id: string; status: string; hasLogo: boolean; archivedAt: string | null; deletionRequestedAt?: string | null; organization?: {id: string; name: string} | null; role: MemberRole;
}
export interface OrgBranch {
  id: string; name: string; address: string; landmarks: string; hours: Hours;
  phones: string[]; email: string; archivedAt: string | null;
  memberIds: string[]; serviceIds: string[]; phoneNumberIds: string[];
}
export interface OrgMember {
  id: string; userId: string; name: string; displayName?: string; email: string; role: MemberRole;
  permissions: Record<string, boolean>; branchIds: string[]; serviceIds: string[];
  hours: Hours; transferPhone: string; disabledAt: string | null; removedAt: string | null;
}
export interface OrgInvitation {
  id: string; email: string; role: MemberRole; branchIds: string[];
  expiresAt: string; acceptedAt: string | null; revokedAt: string | null; delivery: string; inviteUrl?: string;
}
export interface OrgAudit {
  id: string; actorName?: string; action: string; entity: string; entityId?: string; createdAt?: string; ip?: string; before?: unknown; after?: unknown;
}
export interface OrgOption { id: string; name: string }
export interface OrgOptions { emailInvitations?: boolean; branches: OrgOption[]; members: OrgOption[]; services: OrgOption[]; phoneNumbers: { id: string; e164: string }[] }
export type OrgResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

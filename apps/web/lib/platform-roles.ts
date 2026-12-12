import { z } from "zod";

export const platformDepartments = ["sales", "moderator", "support", "finance", "engineer"] as const;
export const platformRoles = ["platform_owner", ...platformDepartments] as const;
export const platformAccessResult = z.object({ roles: z.array(z.enum(platformRoles)), tenantAccessGranted: z.literal(false) });
export const platformAccessInput = z.object({
  userId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  roles: z.array(z.enum(platformDepartments)).max(platformDepartments.length).refine((roles) => roles.length === new Set(roles).size),
});
export type Department = typeof platformDepartments[number];

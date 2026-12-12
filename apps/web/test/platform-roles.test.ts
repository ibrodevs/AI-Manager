import { expect, test } from "vitest";
import { platformAccessInput, platformAccessResult } from "../lib/platform-roles";

test("staff department updates accept only known departments, not platform ownership", () => {
  expect(platformAccessInput.safeParse({ userId: 42, roles: ["sales", "finance"] }).success).toBe(true);
  expect(platformAccessInput.safeParse({ userId: 42, roles: [] }).success).toBe(true);
  expect(platformAccessInput.safeParse({ userId: 42, roles: ["platform_owner"] }).success).toBe(false);
  expect(platformAccessInput.safeParse({ userId: 42, roles: ["sales", "sales"] }).success).toBe(false);
  expect(platformAccessInput.safeParse({ userId: 0, roles: ["sales"] }).success).toBe(false);
  expect(platformAccessResult.safeParse({ roles: ["platform_owner"], tenantAccessGranted: true }).success).toBe(false);
});

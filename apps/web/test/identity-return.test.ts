import { expect, test } from "vitest";
import { identityLink, identityReturn } from "../lib/identity-return";

test("authentication return paths are local and allowlisted", () => {
  for (const bad of ["https://example.com", "//example.com", "/app%2f..", "/app\\x", "/invite/x?continue=//example.com", "/api/private", ["//example.com"]]) {
    expect(identityReturn(bad)).toBe("/app");
  }
  expect(identityReturn("/invite/sample_safe-token")).toBe("/invite/sample_safe-token");
  expect(identityLink("/register", "/workspaces")).toBe("/register?next=%2Fworkspaces");
  expect(identityLink("/login", "//example.com")).toBe("/login");
});

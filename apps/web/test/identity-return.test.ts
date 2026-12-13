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

test("a demo registration carries only a fixed intent and never selects a workspace", async () => {
  const { DEMO_IMPORT_PATH, DEMO_WORKSPACES_PATH, demoWorkspaceIntent, identityDestination } = await import("../lib/identity-return");
  expect(identityLink("/register", DEMO_IMPORT_PATH)).toBe("/register?next=%2Fapp%2Fdemo-import");
  expect(identityDestination(DEMO_IMPORT_PATH)).toBe(DEMO_WORKSPACES_PATH);
  expect(identityDestination("/app/demo-import?company=test")).toBe("/app");
  expect(demoWorkspaceIntent("demo-import")).toBe(true);
  expect(demoWorkspaceIntent(["demo-import"])).toBe(false);
  expect(demoWorkspaceIntent("another-option")).toBe(false);
});

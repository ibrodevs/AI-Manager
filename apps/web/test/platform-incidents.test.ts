import { expect, it } from "vitest";
import { counters, incident, incidentRoute, pageResult, registration, transition } from "@/lib/platform-incidents";

const id = "ed6d457f-c3c0-450b-af65-40761154baab";
const now = "2026-12-13T15:00:00Z";
const payload = { signalKey: "INC-12345", component: "database", severity: "high", reason: "OPS-34981" };
const sample = { ...payload, id, status: "open", version: 1, createdAt: now, updatedAt: now, resolvedAt: null };

it("limits the browser proxy to the three incident operations", () => {
  expect(incidentRoute("GET", ["incidents"])).toBe(true);
  expect(incidentRoute("POST", ["incidents"])).toBe(true);
  expect(incidentRoute("PATCH", ["incidents", id])).toBe(true);
  expect(incidentRoute("DELETE", ["incidents", id])).toBe(false);
  expect(incidentRoute("PATCH", ["incidents", "company"])).toBe(false);
  expect(incidentRoute("GET", ["incidents", id])).toBe(false);
  expect(incidentRoute("POST", ["incidents", "export"])).toBe(false);
});

it("requires an approved ticket syntax and an audit justification before mutation", () => {
  expect(registration.safeParse(payload).success).toBe(true);
  expect(registration.safeParse({ ...payload, signalKey: "INC-9" }).success).toBe(false);
  expect(registration.safeParse({ ...payload, reason: "a@example.invalid" }).success).toBe(false);
  expect(transition.safeParse({ version: 1, status: "in_progress", reason: "" }).success).toBe(false);
  expect(transition.safeParse({ version: 3, status: "open", reason: payload.reason }).success).toBe(false);
});

it("rejects partial or inconsistent results instead of showing empty or successful operations", () => {
  expect(pageResult.safeParse({ items: [] }).success).toBe(false);
  expect(counters.safeParse({ open: 1, inProgress: 0, resolved: 0, total: 0 }).success).toBe(false);
  expect(incident.safeParse({ ...sample, version: 2 }).success).toBe(false);
  expect(incident.safeParse({ ...sample, version: 3, status: "resolved" }).success).toBe(false);
  expect(incident.parse(sample)).not.toHaveProperty("reason");
});

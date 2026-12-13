import { describe, expect, it } from "vitest";
import { aiGatewayStatus } from "../lib/ai-gateway-status";

const status = {
  providerStatus: "not_connected", syntheticEnabled: true, assistantMode: "off",
  assistantConfigVersion: "1", knowledgeVersion: null, history: [],
};

describe("owner gateway status contract", () => {
  it("keeps a stored configuration separate from a not-connected provider", () => {
    expect(aiGatewayStatus.parse(status)).toEqual(status);
  });

  it("does not accept a connected or unknown result in the pre-AI stage", () => {
    expect(aiGatewayStatus.safeParse({ ...status, providerStatus: "connected" }).success).toBe(false);
  });

  it("retains allowlisted diagnostics and discards unapproved output fields", () => {
    const row = { id: "synthetic-1", operation: "finish_conversation", status: "succeeded",
      code: "", at: "2026-12-12T18:00:00Z", timelineId: "fixture-run" };
    expect(aiGatewayStatus.parse({
      ...status, token: "synthetic-extra", history: [{ ...row, raw: "unapproved synthetic text" }],
    })).toEqual({ ...status, history: [row] });
    expect(aiGatewayStatus.safeParse({ ...status, history: [{ ...row, code: "an unapproved sentence" }] }).success).toBe(false);
  });

  it("fails closed only for malformed optional queue metadata", () => {
    const event = { id: "event-1", kind: "conversation.ended", objectId: "fixture-object",
      conversationId: null, correlationId: "fixture-run", schemaVersion: 1,
      occurredAt: "2026-12-12T18:00:00Z", processedAt: null, state: "queued", attempts: 0, code: "" };
    expect(aiGatewayStatus.parse({ ...status, events: [{ ...event, raw: "synthetic private field" }] }).events).toEqual([event]);
    expect(aiGatewayStatus.parse({ ...status, events: [{ ...event, attempts: -1 }] }).events).toBeUndefined();
  });
});

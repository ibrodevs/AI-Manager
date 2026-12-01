import "server-only";
import { randomUUID } from "node:crypto";
import { djangoFetch } from "../django";
import type { AssistantReply } from "../actions";

/**
 * BFF only: the browser sends text and ids. Django runs the model, the functions and
 * the audit trail (AI 01–02). Nothing returned here is trusted as an action result.
 * turnId lets a retry reuse the same turn, so a repeated request cannot duplicate a message or lead.
 */
export async function djangoAssistantTurn(input: { conversationId?: string; message: string; channel?: "voice" | "chat"; turnId?: string }): Promise<AssistantReply> {
  return djangoFetch<AssistantReply>("/assistant/turns/", {
    method: "POST",
    body: JSON.stringify({
      conversationId: input.conversationId,
      message: input.message,
      channel: input.channel ?? "chat",
      turnId: input.turnId ?? randomUUID(),
    }),
    // The server caps the model call at AI_LLM_TIMEOUT_S; this leaves room for tool calls and saving.
    timeoutMs: 30_000,
    passDetail: true,
  });
}

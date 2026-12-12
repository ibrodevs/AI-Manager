import { z } from "zod";

const reference = z.string().regex(/^[A-Za-z0-9_.:-]{1,80}$/);
const code = z.string().regex(/^[A-Za-z0-9_.:-]{0,80}$/);
export const aiGatewayStatus = z.object({
  providerStatus: z.literal("not_connected"),
  syntheticEnabled: z.boolean(),
  assistantMode: reference.nullable(),
  assistantConfigVersion: reference.nullable(),
  knowledgeVersion: reference.nullable(),
  history: z.array(z.object({
    id: reference,
    operation: reference,
    status: z.enum(["succeeded", "replayed", "rejected"]),
    code,
    at: z.iso.datetime({ offset: true }),
    timelineId: reference.nullable(),
  })).max(100),
  events: z.array(z.object({
    id: reference, kind: reference, objectId: reference, conversationId: reference.nullable(),
    correlationId: reference, schemaVersion: z.number().int().positive(),
    occurredAt: z.iso.datetime({ offset: true }),
    processedAt: z.iso.datetime({ offset: true }).nullable(),
    state: reference, attempts: z.number().int().nonnegative(), code,
  })).max(25).optional().catch(undefined),
});

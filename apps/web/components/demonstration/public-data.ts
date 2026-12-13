import { z } from "zod";
import { demoCode, demoToken } from "@/lib/demonstration-routes";
import { DemoError, demoFetch } from "./contract";

const role = z.enum(["autoservice", "clinic", "salon", "dental", "polyclinic", "general"]);
const text = z.string();
const person = z.object({ name: text });
const template = z.object({
  slug: role, version: z.number().int().positive(), companyName: text, description: text,
  services: person.array(), staff: person.array(), schedule: text, bookingRules: text,
  prices: z.object({ name: text, amount: z.number().int().nonnegative(), currency: z.enum(["KGS", "KZT", "RUB", "USD"]) }).array(),
  faq: z.object({ question: text, answer: text }).array(),
  slots: z.object({ id: text, label: text, service: text }).array(),
  assistantSettings: z.object({ greeting: text, tone: text }),
});
const discovery = z.object({ enabled: z.boolean(), templates: template.array() });
const date = z.iso.datetime({ offset: true });
const session = z.object({
  id: z.uuid(), role, template, mode: z.enum(["template", "your_business"]),
  state: z.enum(["active", "finished", "revoked"]), createdAt: date, expiresAt: date,
  history: z.object({
    action: z.enum(["switch_role", "create_lead", "create_booking", "finish", "approve_result_link", "revoke_result_link", "revoke"]),
    label: text, at: date,
  }).array(),
  lead: z.object({ id: z.uuid(), role }).nullable(),
  booking: z.object({ id: z.uuid(), role, slotId: text, label: text }).nullable(),
  resultLinkStatus: z.enum(["not_requested", "prepared_only", "revoked"]),
  reviewStatus: z.enum(["not_requested", "pending", "approved", "rejected"]),
  sourceUrl: text.nullable(), accessCode: text.regex(demoCode).optional(),
}).refine(s => s.template.slug === s.role);
const envelope = z.object({ session, resultToken: text.regex(demoToken).optional() });

function required<T>(result: z.ZodSafeParseResult<T>) {
  if (!result.success) throw new DemoError("Invalid demo response", 502, "invalid_response");
  return result.data;
}

export async function loadCatalogue() {
  return required(discovery.safeParse(await demoFetch("templates")));
}

export async function readDemo(path: "sessions" | "session" | "session/result" | "session/result/shared" | "session/actions", payload?: object) {
  const value = required(envelope.safeParse(await demoFetch(path, payload ? "POST" : "GET", payload)));
  if (path.startsWith("session/result") && (value.session.state !== "finished" || value.session.resultLinkStatus !== "prepared_only")) {
    throw new DemoError("Inactive demo result", 404);
  }
  return value;
}

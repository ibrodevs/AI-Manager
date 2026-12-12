"use server";

import { z } from "zod";
import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import { MARKETING_SOURCES, UTM_KEYS } from "./marketing-constants";
import { publicBackend } from "./public-marketing";

const formDataSchema = z.object({
  requestId: z.string().uuid(), name: z.string().trim().min(1).max(100),
  companyName: z.string().trim().max(140), contactEmail: z.string().trim().email().max(254),
  source: z.enum(MARKETING_SOURCES), noticeVersion: z.string().min(1).max(40),
  consent: z.literal(true), utm: z.record(z.string(), z.string().max(180)),
});

export async function submitMarketingRequest(form: unknown) {
  const parsed = formDataSchema.safeParse(form);
  if (!parsed.success) return { ok: false, message: "Проверьте имя, email и согласие на обработку." };
  try {
    const data = { ...parsed.data, utm: Object.fromEntries(UTM_KEYS.filter((key) => parsed.data.utm[key]).map((key) => [key, parsed.data.utm[key]])) };
    const response = await publicBackend("/marketing/intake/", data);
    if (response?.status === 202 && (await response.json()).status === "saved") {
      return { ok: true, message: "Запрос сохранён. Автоматическое письмо или сообщение не отправлялось." };
    }
    if (response?.status === 400) return { ok: false, message: "Проверьте поля и согласие. Если условия изменились, обновите страницу." };
    if (response?.status === 429) return { ok: false, message: "Слишком много запросов. Повторите немного позже." };
  } catch { /* A retry keeps its request ID when response is unknown. */ }
  return { ok: false, message: "Не удалось подтвердить сохранение запроса. Повторите позже." };
}

const staffResult = z.object({
  nextCursor: z.string().nullable(),
  results: z.array(z.object({
    id: z.string().uuid(), kind: z.string(), source: z.string(), name: z.string(), companyName: z.string(),
    contactEmail: z.string(), utm: z.record(z.string(), z.string()), createdAt: z.string().datetime({ offset: true }),
  })),
});

export async function readMarketingRequests(cursor?: string) {
  if (!isDjango) return { state: "denied" as const };
  try {
    const q = typeof cursor === "string" && cursor.length <= 1000 ? `?${new URLSearchParams({ cursor })}` : "";
    const rows = staffResult.parse(await djangoFetch(`/platform-management/marketing/requests/${q}`, { companyId: null }));
    return { state: "ready" as const, ...rows };
  } catch (error) {
    if (error instanceof DjangoError && [401, 403].includes(error.status)) return { state: "denied" as const };
    return { state: "unavailable" as const };
  }
}

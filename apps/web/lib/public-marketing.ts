import "server-only";
import { z } from "zod";
import { env, isDjango } from "./env";

export async function publicBackend(path: "/marketing/intake/" | "/plans/catalog/", body?: unknown) {
  if (!isDjango) return undefined;
  const response = await fetch(`${env.DJANGO_API_URL}/platform-management${path}`, {
    cache: "no-store", redirect: "error", credentials: "omit", signal: AbortSignal.timeout(8000),
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  return response;
}

export async function intakeStatus() {
  try {
    const res = await publicBackend("/marketing/intake/");
    const state = res?.ok && z.object({ enabled: z.boolean(), noticeVersion: z.string().max(40) }).safeParse(await res.json());
    if (state && state.success) return state.data;
  } catch { /* An unavailable upstream never enables the form. */ }
  return { enabled: false, noticeVersion: "" };
}

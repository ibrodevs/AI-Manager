"use server";
import { cookies } from "next/headers";
import { DjangoError, djangoFetch, DJANGO_COOKIE } from "./django";
import { isDjango } from "./env";
import { DJANGO_REFRESH_COOKIE } from "./django-session-cookies";

export async function revokeDjangoSessions(id?: string) {
  if (!isDjango || (id !== undefined && id !== "current" && !/^[0-9a-f-]{36}$/.test(id))) return { ok: false as const, error: "Недопустимая сессия." };
  try {
    await djangoFetch(id === "current" ? "/auth/session/" : id ? `/auth/sessions/${id}/` : "/auth/sessions/", { method: "DELETE" });
    if (!id || id === "current") {
      const store = await cookies();
      for (const key of [DJANGO_COOKIE, DJANGO_REFRESH_COOKIE, "company"]) store.delete(key);
    }
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof DjangoError ? error.message : "Не удалось завершить сессию." };
  }
}

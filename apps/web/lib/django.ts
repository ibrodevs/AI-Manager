import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { env } from "./env";

export class DjangoError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}
import { DJANGO_COOKIE } from "./django-session-cookies";
export { DJANGO_COOKIE } from "./django-session-cookies";

/** Tokens stay in httpOnly cookies; requests to Django run only on the Next.js server. */
export async function djangoFetch<T>(path: string, init?: RequestInit & { timeoutMs?: number; passDetail?: boolean; companyId?: string | null }): Promise<T> {
  const store = await cookies();
  const { timeoutMs = 15_000, passDetail = false, companyId, ...requestInit } = init ?? {};
  const headers = new Headers(requestInit.headers);
  if (!(requestInit.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const token = store.get(DJANGO_COOKIE)?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const company = companyId === undefined ? store.get("company")?.value : companyId;
  if (company) headers.set("X-Company-ID", company);
  let res: Response;
  try {
    res = await fetch(`${env.DJANGO_API_URL}${path}`, { ...requestInit, headers, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new DjangoError("Не удалось связаться с сервером. Повторите попытку.", 503);
  }
  if (!res.ok) {
    const error = await res.json().catch(() => null) as { detail?: unknown; code?: unknown } | null;
    // Only routes that opt in (AI turns) show server reasons for 409/429/503; other 5xx stay generic.
    const honest = passDetail && [409, 429, 503].includes(res.status) && typeof error?.detail === "string";
    const detail = honest ? error.detail as string : res.status >= 500 ? "Сервер временно недоступен. Повторите попытку." : typeof error?.detail === "string" ? error.detail : res.status === 401 ? "Войдите снова." : res.status === 403 ? "Недостаточно прав." : res.status === 404 ? "Объект не найден." : "Проверьте введённые данные.";
    throw new DjangoError(detail, res.status, typeof error?.code === "string" ? error.code : undefined);
  }
  if (res.status === 204) return undefined as T;
  try { return await res.json() as T; }
  catch { throw new DjangoError("Сервер вернул некорректный ответ. Повторите попытку.", 502); }
}
const readCached = cache((name: string, id?: string, days?: number) => {
  const query = new URLSearchParams();
  if (id) query.set("id", id);
  if (days) query.set("days", String(days));
  return djangoFetch<unknown>(`/read/${name}/?${query}`);
});
export const djangoRead = <T>(name: string, id?: string, days?: number) => readCached(name, id, days) as Promise<T>;
export async function djangoAction<T = undefined>(name: string, args: unknown[]): Promise<{ ok: true; data?: T } | { ok: false; error: string }> {
  try {
    const data = await djangoFetch<T>(`/commands/${name}/`, { method: "POST", body: JSON.stringify({ args }) });
    if (name !== "setField") revalidatePath("/app", "layout");
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof DjangoError ? e.message : "Не удалось связаться с сервером. Повторите попытку." };
  }
}

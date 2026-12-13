"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { djangoFetch, DjangoError } from "./django";
import { accessCookieSeconds, DJANGO_COOKIE, DJANGO_REFRESH_COOKIE, djangoCookieOptions, refreshCookieSeconds, validDjangoTokens } from "./django-session-cookies";
import { isDjango } from "./env";
import type { IdentityChannels, IdentityProfile } from "./identity-types";

const credentials = z.object({
  mode: z.enum(["password", "code", "register", "reset"]),
  step: z.enum(["start", "challenge", "totp"]),
  contact: z.string().trim().max(254),
  password: z.string().max(200),
  name: z.string().trim().max(100),
  consent: z.boolean(),
  challenge: z.string().min(10).max(500).optional(),
  code: z.string().max(6),
  otp: z.string().max(6).optional(),
});

type Failure = { ok: false; error: string; code?: string; status?: number; retryAfterSeconds?: number };
type AuthOutcome = Failure | { ok: true; kind: "session" }
  | { ok: true; kind: "completed"; reason: "register" | "reset" }
  | { ok: true; kind: "totp"; challenge: string; setupSecret?: string }
  | { ok: true; kind: "challenge"; challenge?: string };
type RemoteAuthResponse = {
  mfaRequired?: boolean; challengeId?: string; setupSecret?: string;
};

const failure = (e?: unknown): Failure => ({
  ok: false, error: e instanceof DjangoError ? e.message : "Не удалось выполнить запрос. Проверьте данные и повторите попытку.",
  code: e instanceof DjangoError ? e.code : undefined,
  status: e instanceof DjangoError ? e.status : undefined,
  retryAfterSeconds: e instanceof DjangoError ? e.retryAfterSeconds : undefined,
});
const post = <T>(path: string, payload: unknown) => djangoFetch<T>(path, {
  method: "POST", body: JSON.stringify(payload), passDetail: true,
});
const channelOff = { email: false, sms: false, google: false };

async function storeTokens(value: unknown) {
  if (!validDjangoTokens(value)) throw new Error("Invalid session response");
  const store = await cookies();
  store.set(DJANGO_COOKIE, value.token, djangoCookieOptions(accessCookieSeconds(value)));
  if (value.refreshToken) store.set(DJANGO_REFRESH_COOKIE, value.refreshToken, djangoCookieOptions(refreshCookieSeconds(value)));
  else store.delete(DJANGO_REFRESH_COOKIE);
}
async function startSession(value: unknown) {
  (await cookies()).delete("company");
  await storeTokens(value);
  revalidatePath("/", "layout");
}

export async function readIdentityChannels(): Promise<IdentityChannels> {
  if (!isDjango) return channelOff;
  try {
    const value = await djangoFetch<Partial<IdentityChannels>>("/auth/channels/");
    if (typeof value?.email === "boolean" && typeof value.sms === "boolean" && typeof value.google === "boolean") {
      return { email: value.email, sms: value.sms, google: value.google };
    }
  } catch { /* A failed read is not a confirmed provider configuration. */ }
  return { ...channelOff, unavailable: true };
}

export async function runIdentityFlow(input: z.input<typeof credentials>): Promise<AuthOutcome> {
  if (!isDjango) return failure();
  const parsed = credentials.safeParse(input);
  if (!parsed.success) return failure();
  const { mode, step, contact, password, name, consent, challenge, code, otp } = parsed.data;
  try {
    if (step === "totp") {
      if (!challenge || !/^\d{6}$/.test(code)) return failure();
      const value = await post<RemoteAuthResponse>("/auth/mfa/verify/", { challengeId: challenge, otp: code });
      await startSession(value);
      return { ok: true, kind: "session" };
    }
    if (mode === "password") {
      if (step !== "start" || !contact || !password) return failure();
      const value = await post<RemoteAuthResponse>("/auth/login/", { identifier: contact, password });
      if (value.mfaRequired && typeof value.challengeId === "string") return { ok: true, kind: "totp", challenge: value.challengeId, setupSecret: value.setupSecret };
      await startSession(value);
      return { ok: true, kind: "session" };
    }
    if (!contact) return failure();
    if (step === "start") {
      const path = mode === "register" ? "/auth/register/" : mode === "reset" ? "/auth/password-reset/start/" : "/auth/login-code/start/";
      const value = await post<RemoteAuthResponse>(path, mode === "register" ? { identifier: contact, password, name, acceptedTerms: consent } : { identifier: contact });
      if (typeof value?.challengeId !== "string") return failure();
      return { ok: true, kind: "challenge", challenge: value.challengeId };
    }
    if (!challenge || !/^\d{6}$/.test(code)) return failure();
    const payload = { challengeId: challenge, code };
    if (mode === "reset") {
      await post("/auth/password-reset/complete/", { ...payload, password, ...(otp ? { otp } : {}) });
      return { ok: true, kind: "completed", reason: "reset" };
    }
    const value = await post<RemoteAuthResponse>(mode === "register" ? "/auth/register/complete/" : "/auth/login-code/complete/", payload);
    if (value.mfaRequired && typeof value.challengeId === "string") return { ok: true, kind: "totp", challenge: value.challengeId, setupSecret: value.setupSecret };
    await startSession(value);
    return { ok: true, kind: "session" };
  } catch (error) { return failure(error); }
}

export async function refreshIdentitySession() {
  if (!isDjango) return failure();
  const store = await cookies();
  const refreshToken = store.get(DJANGO_REFRESH_COOKIE)?.value;
  if (!refreshToken && !store.has(DJANGO_COOKIE)) return { ok: false as const, error: "Для обновления сессии войдите снова." };
  try {
    const value = await post("/auth/refresh/", refreshToken ? { refreshToken } : {});
    await storeTokens(value);
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

export async function readIdentityProfile(): Promise<IdentityProfile> {
  if (!isDjango) throw new Error("Identity profile is only available with Django");
  const value = await djangoFetch<Partial<IdentityProfile> & { language?: string }>("/auth/profile/", { companyId: null });
  return { name: value.name ?? "", email: value.email ?? "", phone: value.phone ?? "", emailVerified: value.emailVerified === true, phoneVerified: value.phoneVerified === true, locale: value.language ?? "ru", notifications: value.notifications !== false, hasPhoto: value.hasPhoto === true, mfaEnabled: value.mfaEnabled === true, mfaRequired: value.mfaRequired === true };
}

const profileInput = z.object({
  name: z.string().trim().min(1).max(100),
  locale: z.enum(["ru", "ky"]),
  notifications: z.boolean(),
});

export async function updateIdentityProfile(input: z.input<typeof profileInput>) {
  if (!isDjango) return failure();
  const v = profileInput.safeParse(input);
  if (!v.success) return failure();
  try {
    await djangoFetch("/auth/profile/", { method: "PATCH", body: JSON.stringify({ ...v.data, locale: undefined, language: v.data.locale }), passDetail: true, companyId: null });
    (await cookies()).set("locale", v.data.locale, { path: "/", sameSite: "lax", maxAge: 31_536_000 });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

export async function requestProfileContact(contact: string, currentPassword: string) {
  const args = z.object({ identifier: z.string().trim().min(1).max(254), currentPassword: z.string().min(1).max(200) }).safeParse({ identifier: contact, currentPassword });
  if (!isDjango || !args.success) return failure();
  try {
    const value = await post<{ challengeId: string }>("/auth/contact/start/", args.data);
    if (!value?.challengeId) return failure();
    return { ok: true as const, challenge: value.challengeId };
  } catch (error) { return failure(error); }
}

export async function verifyProfileContact(challenge: string, code: string) {
  if (!isDjango || typeof challenge !== "string" || challenge.length > 500 || typeof code !== "string" || !/^\d{6}$/.test(code)) return failure();
  try {
    await post("/auth/contact/complete/", { challengeId: challenge, code });
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

export async function changeIdentityPassword(currentPassword: string, password: string) {
  const parsed = z.object({ currentPassword: z.string().min(1).max(200), password: z.string().min(8).max(200) }).safeParse({ currentPassword, password });
  if (!isDjango || !parsed.success) return failure();
  try {
    await post("/auth/password/", parsed.data);
    const store = await cookies();
    for (const key of [DJANGO_COOKIE, DJANGO_REFRESH_COOKIE, "company"]) store.delete(key);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

export async function beginIdentityMfa(currentPassword: string) {
  if (!isDjango || typeof currentPassword !== "string" || currentPassword.length > 200) return failure();
  try {
    const value = await post<RemoteAuthResponse>("/auth/mfa/enroll/", currentPassword ? { currentPassword } : {});
    if (typeof value.challengeId !== "string") return failure();
    return { ok: true as const, challenge: value.challengeId, setupSecret: value.setupSecret };
  } catch (error) { return failure(error); }
}

export async function confirmIdentityMfa(challenge: string, code: string) {
  if (!isDjango || typeof challenge !== "string" || challenge.length > 500 || typeof code !== "string" || !/^\d{6}$/.test(code)) return failure();
  try {
    await storeTokens(await post("/auth/mfa/verify/", { challengeId: challenge, otp: code }));
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

export async function saveIdentityPhoto(input: FormData) {
  if (!isDjango || !(input instanceof FormData)) return failure();
  const photo = input.get("photo");
  if (!(photo instanceof File) || photo.size === 0 || photo.size > 1024 * 1024 || !["image/jpeg", "image/png"].includes(photo.type)) return failure();
  try {
    await djangoFetch("/auth/photo/", { method: "PUT", body: input, companyId: null, passDetail: true });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

export async function removeIdentityPhoto() {
  if (!isDjango) return failure();
  try {
    await djangoFetch("/auth/photo/", { method: "DELETE", companyId: null, passDetail: true });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) { return failure(error); }
}

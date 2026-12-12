"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import { identityReturn } from "./identity-return";
import {
  GOOGLE_BROWSER_COOKIE, GOOGLE_MFA_COOKIE, googleAuthorizationUrl, googleBrowserCookieOptions,
  googleBrowserFlow, googleMfaCookieOptions, googleMfaFlow, packGoogleFlow,
} from "./django-google-flow";
import {
  accessCookieSeconds, DJANGO_COOKIE, DJANGO_REFRESH_COOKIE, djangoCookieOptions,
  refreshCookieSeconds, validDjangoTokens,
} from "./django-session-cookies";

const unavailable = { ok: false as const, error: "Вход через Google сейчас недоступен." };

export async function startGoogleIdentity(acceptedTerms: boolean, next: string) {
  if (!isDjango || typeof acceptedTerms !== "boolean") return unavailable;
  try {
    const result = await djangoFetch<{ authorizationUrl?: unknown; browserToken?: unknown }>("/auth/google/start/", {
      method: "POST", body: JSON.stringify({ acceptedTerms }), companyId: null,
    });
    const authorizationUrl = googleAuthorizationUrl(result.authorizationUrl);
    if (!authorizationUrl || typeof result.browserToken !== "string") return unavailable;
    const value = packGoogleFlow({ browserToken: result.browserToken, next: identityReturn(next) });
    if (!googleBrowserFlow(value)) return unavailable;
    (await cookies()).set(GOOGLE_BROWSER_COOKIE, value, googleBrowserCookieOptions);
    return { ok: true as const, authorizationUrl };
  } catch { return unavailable; }
}

export async function finishGoogleMfa(otp: string) {
  if (!isDjango || typeof otp !== "string" || !/^\d{6}$/.test(otp)) return unavailable;
  const store = await cookies();
  const flow = googleMfaFlow(store.get(GOOGLE_MFA_COOKIE)?.value);
  if (!flow) return unavailable;
  try {
    const result = await djangoFetch<unknown>("/auth/mfa/verify/", {
      method: "POST", body: JSON.stringify({ challengeId: flow.challengeId, otp }), companyId: null,
    });
    if (!validDjangoTokens(result) || !result.refreshToken) return unavailable;
    store.set(DJANGO_COOKIE, result.token, djangoCookieOptions(accessCookieSeconds(result)));
    store.set(DJANGO_REFRESH_COOKIE, result.refreshToken, djangoCookieOptions(refreshCookieSeconds(result)));
    store.set(GOOGLE_MFA_COOKIE, "", { ...googleMfaCookieOptions, maxAge: 0 });
    store.delete("company");
    revalidatePath("/", "layout");
    return { ok: true as const, next: flow.next };
  } catch (error) {
    return error instanceof DjangoError ? { ok: false as const, error: error.message } : unavailable;
  }
}

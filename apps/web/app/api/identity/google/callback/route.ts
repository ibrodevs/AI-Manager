import { type NextRequest, NextResponse } from "next/server";
import { djangoFetch, DjangoError } from "@/lib/django";
import { isDjango } from "@/lib/env";
import {
  GOOGLE_BROWSER_COOKIE, GOOGLE_MFA_COOKIE, GOOGLE_VERIFY, googleBrowserCookieOptions,
  googleBrowserFlow, googleMfaCookieOptions, googleMfaFlow, packGoogleFlow,
} from "@/lib/django-google-flow";
import {
  accessCookieSeconds, DJANGO_COOKIE, DJANGO_REFRESH_COOKIE,
  djangoCookieOptions, refreshCookieSeconds, validDjangoTokens,
} from "@/lib/django-session-cookies";
import { identityDestination, identityLink } from "@/lib/identity-return";

export async function GET(request: NextRequest) {
  const flow = googleBrowserFlow(request.cookies.get(GOOGLE_BROWSER_COOKIE)?.value);
  const redirect = (destination: string) => {
    const response = NextResponse.redirect(new URL(destination, request.url), 303);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(GOOGLE_BROWSER_COOKIE, "", { ...googleBrowserCookieOptions, maxAge: 0 });
    response.cookies.set(GOOGLE_MFA_COOKIE, "", { ...googleMfaCookieOptions, maxAge: 0 });
    return response;
  };
  const failure = (reason: "google" | "google_terms_required" = "google") => {
    const link = identityLink("/login", flow?.next);
    return redirect(`${link}${link.includes("?") ? "&" : "?"}error=${reason}`);
  };
  const query = request.nextUrl.searchParams;
  const code = query.get("code");
  const state = query.get("state");
  if (!isDjango || !flow || !code || code.length > 2048 || !state || state.length > 160 || query.has("error") || query.getAll("state").length !== 1 || query.getAll("code").length !== 1) return failure();

  try {
    const result = await djangoFetch<{
      mfaRequired?: boolean; challengeId?: string; setupSecret?: string;
    }>("/auth/google/complete/", {
      method: "POST", body: JSON.stringify({ state, code, browserToken: flow.browserToken }), companyId: null,
    });
    if (result.mfaRequired) {
      if (!result.challengeId) return failure();
      const value = packGoogleFlow({ challengeId: result.challengeId, setupSecret: result.setupSecret, next: flow.next });
      if (!googleMfaFlow(value)) return failure();
      const response = redirect(GOOGLE_VERIFY);
      response.cookies.set(GOOGLE_MFA_COOKIE, value, googleMfaCookieOptions);
      return response;
    }
    if (!validDjangoTokens(result) || !result.refreshToken) return failure();
    const response = redirect(identityDestination(flow.next));
    response.cookies.set(DJANGO_COOKIE, result.token, djangoCookieOptions(accessCookieSeconds(result)));
    response.cookies.set(DJANGO_REFRESH_COOKIE, result.refreshToken, djangoCookieOptions(refreshCookieSeconds(result)));
    response.cookies.delete("company");
    return response;
  } catch (error) { return failure(error instanceof DjangoError && error.code === "google_terms_required" ? "google_terms_required" : "google"); }
}

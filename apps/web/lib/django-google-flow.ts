import "server-only";
import { identityReturn } from "./identity-return";
import { djangoCookieOptions } from "./django-session-cookies";

export const GOOGLE_BROWSER_COOKIE = "all_google_browser";
export const GOOGLE_MFA_COOKIE = "all_google_mfa";
export const GOOGLE_CALLBACK = "/api/identity/google/callback";
export const GOOGLE_VERIFY = "/login/google/verify";

export const googleBrowserCookieOptions = { ...djangoCookieOptions(300), path: GOOGLE_CALLBACK };
export const googleMfaCookieOptions = { ...djangoCookieOptions(300), path: GOOGLE_VERIFY };

interface BrowserFlow {
  browserToken: string;
  next: string;
}
interface MfaFlow {
  challengeId: string;
  setupSecret?: string;
  next: string;
}

export const packGoogleFlow = (value: BrowserFlow | MfaFlow) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

function unpack(value?: string): Record<string, unknown> | undefined {
  if (!value || !/^[A-Za-z0-9_-]{10,1200}$/.test(value)) return;
  try {
    const data: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : undefined;
  } catch { return; }
}

export function googleBrowserFlow(value?: string): BrowserFlow | undefined {
  const data = unpack(value);
  if (!data || typeof data.browserToken !== "string" || !/^[A-Za-z0-9_-]{32,160}$/.test(data.browserToken)) return;
  return { browserToken: data.browserToken, next: identityReturn(data.next) };
}

export function googleMfaFlow(value?: string): MfaFlow | undefined {
  const data = unpack(value);
  if (!data || typeof data.challengeId !== "string" || !/^[0-9a-f-]{36}$/.test(data.challengeId)) return;
  const setupSecret = typeof data.setupSecret === "string" && /^[A-Z2-7]{16,64}$/.test(data.setupSecret) ? data.setupSecret : undefined;
  return { challengeId: data.challengeId, setupSecret, next: identityReturn(data.next) };
}

export function googleAuthorizationUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2500) return;
  try {
    const url = new URL(value);
    return url.origin === "https://accounts.google.com" && url.pathname === "/o/oauth2/v2/auth" && !url.hash && !url.username && !url.password ? url.toString() : undefined;
  } catch { return; }
}

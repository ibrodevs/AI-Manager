export const DJANGO_COOKIE = "all_django_session";

export const DJANGO_REFRESH_COOKIE = "all_django_refresh";

export type DjangoSessionTokens = { token: string; refreshToken?: string; expiresIn?: number; refreshExpiresIn?: number };

export const djangoCookieOptions = (seconds: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: Math.floor(seconds),
});

// Account for delivery time so the protected-page proxy can rotate before
// Django considers an old access token expired.
export const accessCookieSeconds = (session: DjangoSessionTokens) => Math.max(0, Math.min(session.expiresIn ?? 12 * 3600, 12 * 3600) - 5);

export const refreshCookieSeconds = (session: DjangoSessionTokens) => Math.min(session.refreshExpiresIn ?? 7 * 86400, 7 * 86400);

export function validDjangoTokens(value: unknown): value is DjangoSessionTokens {
  if (!value || typeof value !== "object" || !("token" in value) || typeof value.token !== "string" || !/^[a-zA-Z0-9_-]{32,256}$/.test(value.token)) return false;
  if ("refreshToken" in value && (typeof value.refreshToken !== "string" || !/^[a-zA-Z0-9_-]{32,256}$/.test(value.refreshToken))) return false;
  return ["expiresIn", "refreshExpiresIn"].every((key) => {
    const seconds = (value as Record<string, unknown>)[key];
    return seconds === undefined || (typeof seconds === "number" && Number.isInteger(seconds) && seconds > 0 && seconds <= 90 * 86400);
  });
}

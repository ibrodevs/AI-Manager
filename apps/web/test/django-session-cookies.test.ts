import { expect, test } from "vitest";
import { djangoCookieOptions, validDjangoTokens } from "../lib/django-session-cookies";

test("session cookies are HTTP-only, same-site and only accept a valid opaque token envelope", () => {
  expect(djangoCookieOptions(123)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 123 });
  const token = "a".repeat(40);
  const refreshToken = "b".repeat(40);
  expect(validDjangoTokens({ token, refreshToken, expiresIn: 1000, refreshExpiresIn: 604800 })).toBe(true);
  expect(validDjangoTokens({ token, refreshToken: "cookie with spaces" })).toBe(false);
  expect(validDjangoTokens({ token, expiresIn: -10 })).toBe(false);
  expect(validDjangoTokens({ mfaRequired: true, challengeId: "challenge" })).toBe(false);
});

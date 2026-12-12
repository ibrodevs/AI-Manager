import { expect, test } from "vitest";
import { googleAuthorizationUrl, googleBrowserFlow, googleMfaFlow, packGoogleFlow } from "../lib/django-google-flow";

test("OIDC only navigates to Google's exact HTTPS authorization endpoint", () => {
  expect(googleAuthorizationUrl("https://accounts.google.com/o/oauth2/v2/auth?scope=openid")).toBeDefined();
  expect(googleAuthorizationUrl("http://accounts.google.com/o/oauth2/v2/auth")).toBeUndefined();
  expect(googleAuthorizationUrl("https://accounts.google.com.example.com/o/oauth2/v2/auth")).toBeUndefined();
  expect(googleAuthorizationUrl("https://accounts.google.com/o/oauth2/v2/token")).toBeUndefined();
});

test("OAuth callback state is validated and navigation remains local", () => {
  const browserToken = "a".repeat(40);
  expect(googleBrowserFlow(packGoogleFlow({ browserToken, next: "/workspaces" }))).toEqual({ browserToken, next: "/workspaces" });
  expect(googleBrowserFlow(packGoogleFlow({ browserToken, next: "//example.com" }))?.next).toBe("/app");
  expect(googleBrowserFlow(packGoogleFlow({ browserToken: "invalid", next: "/account" }))).toBeUndefined();
  const challengeId = "00000000-0000-0000-0000-000000000000";
  expect(googleMfaFlow(packGoogleFlow({ challengeId, setupSecret: "ZZZZZZZZZZZZZZZZ", next: "/account" }))).toEqual({ challengeId, setupSecret: "ZZZZZZZZZZZZZZZZ", next: "/account" });
});

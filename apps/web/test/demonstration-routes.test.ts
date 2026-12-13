import { describe, expect, it } from "vitest";
import { cookieLifetime, demonstrationRoute } from "@/lib/demonstration-routes";

describe("demonstration browser contract", () => {
  it("uses distinct anonymous, session, shared and account contexts", () => {
    expect(demonstrationRoute("GET", ["templates"])).toBe("public");
    expect(demonstrationRoute("POST", ["sessions"])).toBe("public");
    expect(demonstrationRoute("POST", ["session", "actions"])).toBe("session");
    expect(demonstrationRoute("POST", ["session", "result", "shared"])).toBe("shared");
    expect(demonstrationRoute("POST", ["admin", "review", "lookup"])).toBe("platform");
    expect(demonstrationRoute("PATCH", ["admin", "templates", "autoservice"])).toBe("platform");
    expect(demonstrationRoute("POST", ["transfer", "preview"])).toBe("tenant");
    expect(demonstrationRoute("GET", ["transfer"])).toBeNull();
    expect(demonstrationRoute("GET", ["session", "result", "shared"])).toBeNull();
    expect(demonstrationRoute("GET", ["templates", "one"])).toBeNull();
  });
  it("caps cookie lifetime and fails closed on expired or malformed time", () => {
    const now = Date.parse("2026-01-01T12:00:00Z");
    expect(cookieLifetime("2026-01-01T12:10:00Z", now)).toBe(600);
    expect(cookieLifetime("2026-01-01T13:00:00Z", now)).toBe(1800);
    expect(cookieLifetime("2026-01-01T11:50:00Z", now)).toBe(0);
    expect(cookieLifetime("", now)).toBe(0);
  });
});

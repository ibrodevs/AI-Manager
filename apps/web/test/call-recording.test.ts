import { describe, expect, it } from "vitest";
import { mayRenew, recordingNote } from "@/lib/use-call-recording";

describe("recordingNote", () => {
  it("says nothing when there is no recording or it plays", () => {
    expect(recordingNote(undefined, false, false)).toBeNull();
    expect(recordingNote("none", true, false)).toBeNull();
    expect(recordingNote("ready", false, false)).toBeNull();
  });
  it("names the state instead of a silent player", () => {
    expect(recordingNote("ready", true, false)).toBe("loading");
    expect(recordingNote("ready", false, true)).toBe("expired");
    for (const status of ["pending", "failed", "deleted", "unavailable"] as const) expect(recordingNote(status, false, false)).toBe(status);
  });
});

describe("mayRenew", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const past = "2026-12-23T11:59:00Z";
  it("renews a dead link once, not in a loop", () => {
    expect(mayRenew(past, Number.NEGATIVE_INFINITY, now)).toBe(true);
    expect(mayRenew(past, now - 1_000, now)).toBe(false);
    expect(mayRenew(past, now - 61_000, now)).toBe(true);
  });
  it("does not hide a broken file behind a renewal while the link is alive", () => {
    expect(mayRenew("2026-12-23T12:04:00Z", Number.NEGATIVE_INFINITY, now)).toBe(false);
    expect(mayRenew(undefined, Number.NEGATIVE_INFINITY, now)).toBe(false);
  });
});

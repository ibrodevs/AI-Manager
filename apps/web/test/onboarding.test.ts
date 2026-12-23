import { describe, expect, it } from "vitest";
import { ALL_FIELDS, resumeStep, stepDone } from "../lib/onboarding";
import type { LaunchState } from "../lib/data/types";

const required = ALL_FIELDS.filter((f) => f.level === "required" && !f.key.startsWith("booking.")).map((f) => f.key);
const launch = (done: string[]): LaunchState => ({
  threshold: 70, completeness: 0, requiredFields: required, missingRequired: [], published: false, ready: false,
  moderation: { status: "none", reason: "", version: null, submittedAt: null, decidedAt: null, history: [] },
  steps: (["kb", "number", "moderation"] as const).map((key) => ({ key, done: done.includes(key), href: null, required: true })),
});
const all = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, "x"]));

describe("onboarding progress", () => {
  it("starts from the first step and never counts the optional import", () => {
    expect(resumeStep({}, 0, launch([]))).toBe(1);
    expect(stepDone(2, {}, 0, launch([]))).toBeUndefined();
    expect(resumeStep({ "company.sphere": "autoservice" }, 0, launch([]))).toBe(3);
  });
  it("returns to services, then to the check, then to the launch step", () => {
    expect(resumeStep(all, 0, launch([]))).toBe(5);
    expect(resumeStep(all, 1, launch([]))).toBe(8);
    expect(resumeStep(all, 1, launch(["kb"]))).toBe(10);
  });
  it("booking rules do not hold the owner back unless the server requires them", () => {
    const fields = Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith("booking.")));
    expect(resumeStep(fields, 1, launch(["kb"]))).toBe(10);
    const booking = { ...launch(["kb"]), requiredFields: [...required, "booking.order", "booking.cancel"] };
    expect(resumeStep(fields, 1, booking)).toBe(6);
  });
  it("an empty schedule or list is not a filled field", () => {
    expect(stepDone(4, { ...all, "branch.hours": {} }, 0, null)).toBe(false);
  });
});

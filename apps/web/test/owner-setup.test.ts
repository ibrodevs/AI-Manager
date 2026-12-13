import { expect, it } from "vitest";
import { readOwnerSetup } from "@/components/overview/owner-setup";
import ru from "@/messages/ru.json";
import ky from "@/messages/ky.json";

it("separates onboarding from the decision, without leaking details or assuming manual activation", () => {
  const onboarding = { progress: 100, currentStep: 12 };
  const states = ["draft", "preparing", "queued", "changes_requested", "approved", "rejected", "blocked"];
  for (const state of states) {
    expect(readOwnerSetup({ onboarding, moderation: { state, history: ["private"] } })).toEqual({ onboarding, state });
  }
  for (const language of [ru, ky]) expect(Object.keys(language.overview.owner.states).sort()).toEqual([...states].sort());
});

it("shows unavailable for missing, fractional or out-of-range setup, independently of moderation", () => {
  for (const setup of [null, {}, { progress: 100, currentStep: 13 }, { progress: 50, currentStep: 0 },
    { progress: 5, currentStep: 2.5 }, { progress: -1, currentStep: 1 }, { progress: 101, currentStep: 1 }]) {
    expect(readOwnerSetup({ onboarding: setup, moderation: { state: "queued" } })).toEqual({ onboarding: null, state: "queued" });
  }
  const onboarding = { progress: 0, currentStep: 1 };
  expect(readOwnerSetup({ onboarding, moderation: { state: "new_state" } })).toEqual({ onboarding, state: null });
  expect(readOwnerSetup({})).toEqual({ onboarding: null, state: null });
});

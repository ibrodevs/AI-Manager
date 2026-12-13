import { z } from "zod";

const onboarding = z.object({
  progress: z.number().int().min(0).max(100),
  currentStep: z.number().int().min(1).max(12),
});
const moderation = z.object({
  state: z.enum(["draft", "preparing", "queued", "changes_requested", "approved", "rejected", "blocked"]),
});

// Validate independent fields from the current request. Missing data is not 0% or approval.
export function readOwnerSetup(data: unknown) {
  const source = data && typeof data === "object" ? data : {};
  const setup = onboarding.safeParse("onboarding" in source ? source.onboarding : null);
  const decision = moderation.safeParse("moderation" in source ? source.moderation : null);
  return {
    onboarding: setup.success ? setup.data : null,
    state: decision.success ? decision.data.state : null,
  };
}
export type OwnerSetup = ReturnType<typeof readOwnerSetup>;

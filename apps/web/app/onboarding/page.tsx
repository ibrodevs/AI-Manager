import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { djangoFetch } from "@/lib/django";
import { isDjango } from "@/lib/env";
import { WIZARD, type WizardState } from "@/lib/business-onboarding-types";

export default async function OnboardingIndex() {
  if (!isDjango) redirect("/onboarding/1");
  const session = await requireSession();
  if (session.member.role !== "owner") redirect("/app");
  const state = await djangoFetch<WizardState>(WIZARD, { companyId: session.companyId });
  redirect(`/onboarding/${state.currentStep}`);
}

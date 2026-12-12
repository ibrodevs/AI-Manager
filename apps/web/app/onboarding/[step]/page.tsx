import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { djangoFetch } from "@/lib/django";
import { isDjango } from "@/lib/env";
import { getQuestionnaire, getAssistant } from "@/lib/data/repo";
import { OnboardingView } from "@/components/onboarding/onboarding-view";
import { BusinessWizard } from "@/components/onboarding/business-wizard";
import { WIZARD, type AssistantRevision, type WizardState } from "@/lib/business-onboarding-types";

export const metadata = { title: "Подключение" };

export default async function OnboardingStep({ params }: { params: Promise<{ step: string }> }) {
  const s = await requireSession();
  if (s.member.role !== "owner") redirect("/app");
  const step = Number((await params).step);
  if (!Number.isInteger(step) || step < 1 || step > (isDjango ? 12 : 10)) notFound();
  if (isDjango) {
    const [state, history] = await Promise.all([
      djangoFetch<WizardState>(WIZARD, { companyId: s.companyId }),
      step === 9 ? djangoFetch<AssistantRevision[]>(WIZARD + "assistant/versions/", { companyId: s.companyId }) : Promise.resolve([]),
    ]);
    return <BusinessWizard key={`${state.companyId}:${step}`} step={step} initial={state} history={history} />;
  }
  const [q, assistant] = await Promise.all([getQuestionnaire(s), getAssistant(s)]);
  return <OnboardingView step={step} fields={q.fields} counts={{ services: q.services.filter((x) => x.active).length, staff: q.staff.length, faq: q.faq.filter((x) => x.active).length }} greeting={assistant.greeting} />;
}

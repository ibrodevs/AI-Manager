import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getLaunch, getQuestionnaire } from "@/lib/data/repo";
import { resumeStep } from "@/lib/onboarding";

export default async function OnboardingIndex() {
  const s = await requireSession();
  if (s.member.role !== "owner") redirect("/app");
  const [q, launch] = await Promise.all([getQuestionnaire(s), getLaunch()]);
  redirect(`/onboarding/${resumeStep(q.fields, q.services.filter((x) => x.active).length, launch)}`);
}

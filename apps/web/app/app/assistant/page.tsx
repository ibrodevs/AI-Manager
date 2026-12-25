import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getAssistant, getNumbers, getCurrentPlan, getMembers, getVoiceStatus } from "@/lib/data/repo";
import { isSupabase, isDjango, llmConfig } from "@/lib/env";
import { AssistantView } from "@/components/assistant/assistant-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.assistant");

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant" || s.member.role === "staff") redirect("/app");
  const sp = await searchParams;
  const [settings, numbers, plan, members, voice] = await Promise.all([getAssistant(s), getNumbers(s), getCurrentPlan(s), getMembers(s), getVoiceStatus().catch(() => null)]);
  // Для разговора из браузера телефонный транк и режим AI не нужны — только воркер, медиа и провайдеры речи.
  const blocked = voice?.components.find((c) => c.key !== "sip" && c.key !== "storage" && c.state !== "ok" && c.state !== "test_mode");
  const llm = llmConfig();
  return (
    <AssistantView settings={settings} numbers={numbers} plan={plan} canEdit={can(s.member.role, "publish")} canBilling={can(s.member.role, "view_billing")} autoTest={sp.test === "1"}
      members={members.filter((m) => m.role !== "accountant" && !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name }))}
      workerCall={voice ? { available: voice.browserTest && !blocked, reason: blocked?.detail } : undefined}
      engine={{ llm: !isDjango && !!llm, model: llm?.model, mock: !isSupabase && !isDjango, pending: isDjango }} />
  );
}

import { redirect } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { djangoRead } from "@/lib/django";
import type { Plan } from "@all/types";
import { getAssistant, getNumbers, getCurrentPlan, getMembers } from "@/lib/data/repo";
import { isSupabase, isDjango, llmConfig } from "@/lib/env";
import { AssistantView } from "@/components/assistant/assistant-view";

export const metadata = { title: "Ассистент" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  if (s.member.role === "accountant" || s.member.role === "staff") redirect("/app");
  const sp = await searchParams;
  const [settings, numbers, plan, members] = await Promise.all([getAssistant(s), getNumbers(s), isDjango ? djangoRead<Pick<Plan, "modes">>("getOperationalPlan") : getCurrentPlan(s), getMembers(s)]);
  const llm = llmConfig();
  return (
    <>
    {isDjango && <section aria-label="Подготовка будущего ассистента" className="shrink-0 border-b border-line px-4 py-3 text-sm xl:px-6">
      <h1 className="font-semibold">Конфигурация будущего ассистента</h1>
      <p className="mt-1 text-fg-muted">Версии настройки будущего ассистента хранятся в мастере. Их сохранение не подключает AI, не включает звонки и не меняет текущие параметры.</p>
      <p className="mt-2 font-medium">AI не подключён</p>
      {s.member.role === "owner" && !s.supportMode && <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        <Link href="/onboarding/9" className="inline-flex min-h-11 items-center underline">Открыть конфигурацию будущего ассистента</Link>
        <Link href="/app/assistant/gateway" className="inline-flex min-h-11 items-center underline">Шлюз ассистента</Link>
      </div>}
      <p className="mt-1 text-xs text-fg-muted">Ниже параметры существующего тестового контура и сохранённый скрипт продаж. Они не заменяют версии в мастере.</p>
    </section>}
    <AssistantView settings={settings} numbers={numbers} plan={plan} canEdit={can(s.member.role, "publish")} canBilling={can(s.member.role, "view_billing")} autoTest={!isDjango && sp.test === "1"} allowVoiceTest={!isDjango}
      members={members.filter((m) => m.role !== "accountant" && !m.disabledAt).map((m) => ({ userId: m.userId, name: m.name }))}
      engine={{ llm: !isDjango && !!llm, model: llm?.model, mock: !isSupabase && !isDjango, pending: isDjango }} />
    </>
  );
}

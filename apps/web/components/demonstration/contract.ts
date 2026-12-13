export type Template = {
  slug: string;
  companyName: string;
  description: string;
  services: { name: string }[];
  prices: { name: string; amount: string | number; currency: string }[];
  staff: { name: string }[];
  schedule: string;
  faq: { question: string; answer: string }[];
  bookingRules: string;
  slots: { id: string; label: string; service: string }[];
  assistantSettings: { greeting: string; tone: string };
  version: number;
};

export type DemoSession = {
  id: string;
  mode: "template" | "your_business";
  role: string;
  template: Template;
  createdAt: string;
  expiresAt: string;
  state: "active" | "finished" | "revoked";
  history: { action: string; at: string; label: string }[];
  lead: { id: string; role: string } | null;
  booking: { id: string; slotId: string; label: string; role: string } | null;
  resultLinkStatus: "not_requested" | "prepared_only" | "revoked";
  sourceUrl: string | null;
  reviewStatus: "not_requested" | "pending" | "approved" | "rejected";
};

export const reviewLabels: Record<DemoSession["reviewStatus"], string> = {
  not_requested: "Не запрошена", pending: "Ожидает ручной проверки",
  approved: "Одобрено", rejected: "Отклонено",
};
export const dateLabel = (value: string) => new Date(value).toLocaleString("ru-RU");

export class DemoError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}
export async function demoFetch<T>(path: string, method = "GET", body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/demonstration/" + path, {
      method, credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(22000),
    });
  } catch {
    throw new DemoError("Нет связи с сервисом. Попробуйте ещё раз.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const message = res.status === 429 ? data?.code === "demo_action_limit"
      ? "Лимит действий достигнут. Можно завершить или закрыть демосессию." : "Временный лимит демо достигнут. Попробуйте позже."
      : res.status === 410 ? "Срок действия истёк." : data?.detail || "Демонстрационный сервис временно недоступен.";
    throw new DemoError(message, res.status, data?.code);
  }
  return data;
}

export const box = "min-w-0 [overflow-wrap:anywhere] space-y-4 rounded-xl border border-current/25 p-4 sm:p-6";
export const button = "inline-flex min-h-11 max-w-full whitespace-normal text-center [overflow-wrap:anywhere] items-center justify-center rounded-lg border border-current/50 px-3 text-sm font-semibold hover:bg-current/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
export const field = "block w-full min-w-0 max-w-full rounded-lg border border-current/40 bg-transparent px-3 py-2 focus-visible:outline focus-visible:outline-2";

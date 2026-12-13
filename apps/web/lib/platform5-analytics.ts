export type AnalyticsFilters = { from: string; to: string; branch: string | null; employee: string | null };
export type AnalyticsOption = { id: string; name: string; active?: boolean };
export type AnalyticsMetric = { key: string; label: string; value: string | number | null; unit: string; detail: string; empty: string };
export type AnalyticsSection = { key: string; label: string; rows: AnalyticsMetric[] };
export type AnalyticsDaily = { day: string; calls: number; leads: number; chats: number };
export type AnalyticsReport = { filters: AnalyticsFilters; timezone: string; branches: AnalyticsOption[]; employees: AnalyticsOption[]; sections: AnalyticsSection[];
    trend: AnalyticsDaily[]; unavailable: string; grains: string[];
};
const keys = ["from", "to", "branch", "employee"] as const;
export function analyticsSearch(input: Record<string, string | string[] | null | undefined> | URLSearchParams) {
  const query = new URLSearchParams();
  for (const key of keys) {
    const value = input instanceof URLSearchParams ? input.get(key) : input[key];
    if (typeof value === "string" && value.length) query.set(key, value.slice(0,81));
    else if (Array.isArray(value)) query.set(key, "Некорректный фильтр");
  }
  return query;
}

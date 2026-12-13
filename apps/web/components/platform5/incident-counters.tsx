import { useFormatter, useTranslations } from "next-intl";
import type { Counters } from "@/lib/platform-incidents";

export function IncidentCounters({ values }: { values: Counters }) {
  const t = useTranslations("platformIncidents");
  const format = useFormatter();
  const fields = [["open", "status.open"], ["inProgress", "status.in_progress"], ["resolved", "status.resolved"], ["total", "total"]] as const;
  return <dl aria-label={t("totals")} className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="incident-counters">
    {fields.map(([key, label]) => <div key={key} className="min-w-0 rounded-xl border border-line p-3">
      <dt className="text-sm text-fg-muted">{t(label)}</dt>
      <dd className="mt-1 text-2xl tabular-nums" data-testid={"incident-count-" + key}>{format.number(values[key])}</dd>
    </div>)}
  </dl>;
}

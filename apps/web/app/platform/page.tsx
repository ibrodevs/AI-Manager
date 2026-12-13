import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { z } from "zod";
import { djangoFetch } from "@/lib/django";
import { controlAccess } from "@/lib/platform-management";
import { counters } from "@/lib/platform-incidents";
import { IncidentCounters } from "@/components/platform5/incident-counters";

const count = z.number().int().nonnegative();
const dashboard = z.object({
  companyCount: count.optional(), accountCount: count.optional(), activeAccountCount: count.optional(),
  supportCount: count.optional(), companies: z.record(z.string(), count).optional(),
  workers: z.array(z.object({
    name: z.string(), checked_at: z.iso.datetime({ offset: true }), failed_count: count, processed_count: count,
  })).optional(),
  incidentCounters: z.unknown().optional(),
});

export default async function Page() {
  const [t, journal, format, access] = await Promise.all([
    getTranslations("platformConsole"), getTranslations("platformIncidents"), getFormatter(), controlAccess(),
  ]);
  if (access.state !== "ready") return null;
  let data: z.infer<typeof dashboard> | null = null;
  try {
    const body = await djangoFetch<{ result: unknown }>("/platform-management/control/dashboard/", { companyId: null });
    data = dashboard.parse(body.result);
  } catch { /* Do not render unknown metrics as zeros. */ }
  const incidents = counters.safeParse(data?.incidentCounters);
  const metrics = data ? [
    ...(["companyCount", "accountCount", "activeAccountCount", "supportCount"] as const)
      .map(key => [t(key), data[key]] as const),
    ...Object.entries(data.companies ?? {}).map(([key, value]) =>
      [t.has("company." + key) ? t("company." + key) : key, value] as const),
  ] : [];
  return <section className="space-y-4 [overflow-wrap:anywhere]">
    <h1 className="font-display text-3xl">{t("heading")}</h1>
    {!data && <p role="alert">{t("unavailable")}</p>}
    {metrics.some(([, value]) => value !== undefined) && <dl className="grid gap-4 sm:grid-cols-3">
      {metrics.map(([key, value]) => value !== undefined && <div key={key} className="rounded-xl border border-line p-4">
        <dt>{key}</dt><dd className="mt-2 text-2xl">{format.number(value)}</dd>
      </div>)}
    </dl>}
    {data && access.identity.capabilities.includes("incidents.inspect") && <section className="space-y-3">
      <h2 className="text-lg font-semibold">{journal("title")}</h2>
      {incidents.success ? <IncidentCounters values={incidents.data} /> : <p role="alert">{journal("noSummary")}</p>}
      <Link className="inline-block underline" href="/platform/incidents">{journal("openRegistry")}</Link>
    </section>}
    {data?.workers && <div className="space-y-2">
      <h2 className="text-lg font-semibold">{t("processes")}</h2>
      {data.workers.length ? <ul className="space-y-1 text-sm">{data.workers.map(worker => <li key={worker.name}>
        {t("worker", { name: worker.name, count: format.number(worker.processed_count), errors: format.number(worker.failed_count),
          time: format.dateTime(new Date(worker.checked_at), { dateStyle: "short", timeStyle: "short" }) })}
      </li>)}</ul> : <p className="text-sm text-fg-muted">{t("noWorkers")}</p>}
    </div>}
    <p className="text-sm text-fg-muted">{t("source")}</p>
  </section>;
}

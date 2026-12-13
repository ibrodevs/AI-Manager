import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { z } from "zod";
import { djangoFetch } from "@/lib/django";
import { controlAccess } from "@/lib/platform-management";
import { counters } from "@/lib/platform-incidents";
import { preview } from "@/lib/incident-settings";
import { IncidentCounters } from "@/components/platform5/incident-counters";

const count = z.number().int().nonnegative();
const dashboard = z.object({
  companyCount: count.optional(), accountCount: count.optional(), activeAccountCount: count.optional(),
  supportCount: count.optional(), companies: z.record(z.string(), count).optional(),
  workers: z.array(z.object({
    name: z.string(), checked_at: z.iso.datetime({ offset: true }), failed_count: count, processed_count: count,
  })).optional(),
  incidentCounters: z.unknown().optional(),
  incidentPreview: z.unknown().optional(),
});

export default async function Page() {
  const [t, journal, format, access, settings] = await Promise.all([
    getTranslations("platformConsole"), getTranslations("platformIncidents"), getFormatter(), controlAccess(), getTranslations("incidentSettings"),
  ]);
  if (access.state !== "ready") return null;
  let data: z.infer<typeof dashboard> | null = null;
  try {
    const body = await djangoFetch<{ result: unknown }>("/platform-management/control/dashboard/", { companyId: null });
    data = dashboard.parse(body.result);
  } catch { /* Do not render unknown metrics as zeros. */ }
  const incidents = counters.safeParse(data?.incidentCounters);
  // An omitted field means the preview is off or outside this audience.
  // Only an explicit empty list means there are currently no active incidents.
  const recent = data?.incidentPreview === undefined ? null : preview.safeParse(data.incidentPreview);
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
      {recent && <section data-testid="incident-preview" className="space-y-2">
        <h3 className="font-medium">{settings("preview")}</h3>
        {!recent.success ? <p role="alert">{settings("previewFailed")}</p> : !recent.data.length
          ? <p role="status">{settings("empty")}</p>
          : <ul className="divide-y divide-line rounded-xl border border-line px-3">
            {recent.data.map(row => <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm" key={row.id}>
              <span className="font-semibold">{row.signalKey}</span>
              <span>{journal("component." + row.component)} · {journal("severity." + row.severity)}</span>
              <span>{journal("status." + row.status)}</span>
              <time className="text-fg-muted" dateTime={row.createdAt}>
                {format.dateTime(new Date(row.createdAt), { dateStyle: "short", timeStyle: "short" })}
              </time>
            </li>)}
          </ul>}
      </section>}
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

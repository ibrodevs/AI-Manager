"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@all/ui";
import type { AnalyticsFilters } from "@/lib/platform5-analytics";
import { mimeOf, REPORTS, reportJob, reportList, reportMime, type ReportFormat, type ReportJob } from "@/lib/analytics-reports";

type Action =
  | { kind: "list" }
  | { kind: "create"; format: ReportFormat }
  | { kind: "status" | "discard" | "file"; row: ReportJob };

function saveFile(file: Blob, format: ReportFormat) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "all-manager-analytics." + format;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Remounted on applied filter or membership change. Nothing is queued, polled,
// downloaded or even listed until the user explicitly requests it.
export function BackgroundReports({ filters, scope, zone }: { filters: AnalyticsFilters; scope: string; zone: string }) {
  const t = useTranslations("backgroundReports");
  const fmt = useFormatter();
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [jobs, setJobs] = useState<ReportJob[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [confirm, setConfirm] = useState("");
  const [created, setCreated] = useState<ReportFormat[]>([]);
  const inFlight = useRef<AbortController | null>(null);
  const requestIds = useRef<Partial<Record<ReportFormat, string>>>({});
  useEffect(() => () => inFlight.current?.abort(), []);
  useEffect(() => {
    if (!retryAfter) return;
    const timer = setTimeout(() => setRetryAfter(0), retryAfter * 1000);
    return () => clearTimeout(timer);
  }, [retryAfter]);

  const locked = busy || !!retryAfter;
  const timestamp = (iso: string) => fmt.dateTime(new Date(iso), {
    dateStyle: "short", timeStyle: "medium", timeZone: "UTC",
  }) + " UTC";
  const summary = (range: AnalyticsFilters, timezone: string) =>
    [range.from + " – " + range.to, timezone, range.branch && t("branch"), range.employee && t("employee")].filter(Boolean).join(" · ");

  async function run(action: Action) {
    if (locked || inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirm("");
    if (action.kind === "list") setJobs(null);
    try {
      const headers = new Headers({ "X-Report-Scope": scope });
      const item = "row" in action ? "/" + action.row.id : "";
      let body: string | undefined;
      if (action.kind === "create") {
        // An interrupted response is ambiguous: re-use the original UUID on retry.
        const requestId = requestIds.current[action.format] ??= crypto.randomUUID();
        body = JSON.stringify({ ...filters, fileType: action.format, requestId });
        headers.set("Content-Type", "application/json");
      }
      const response = await fetch(REPORTS + item + (action.kind === "file" ? "/file" : ""), {
        method: action.kind === "create" ? "POST" : action.kind === "discard" ? "DELETE" : "GET",
        headers, body, signal: controller.signal, cache: "no-store", redirect: "error",
      });
      if (!response.ok) {
        const status = response.status;
        if ([401, 403, 404, 410].includes(status) || (action.kind === "file" && status === 409)) setJobs(null);
        if (status === 429) {
          const delay = Number(response.headers.get("Retry-After"));
          if (Number.isInteger(delay) && delay > 0 && delay <= 86400) setRetryAfter(delay);
        }
        setError(t(status === 401 ? "session" : status === 403 ? "denied" : status === 404 ? "missing" :
          status === 409 ? (action.kind === "create" ? "limit" : "notReady") : status === 410 ? "gone" :
          status === 429 ? "rate" : status === 400 ? "invalid" :
          status >= 500 && action.kind === "create" ? "uncertain" : "unavailable"));
        return;
      }
      if (action.kind === "file") {
        if (response.status !== 200 || mimeOf(response) !== reportMime[action.row.fileType]) throw new Error();
        const file = await response.blob();
        if (file.size !== action.row.size) throw new Error();
        if (!controller.signal.aborted) saveFile(file, action.row.fileType);
      } else if (action.kind === "list") {
        setJobs(reportList.parse(await response.json()).items);
      } else if (action.kind === "discard") {
        if (response.status !== 204) throw new Error();
        // The server may have expired the file just before this request.
        setJobs(rows => rows?.filter(job => job.id !== action.row.id) ?? null);
        setNotice(t("discarded"));
      } else {
        const job = reportJob.parse(await response.json());
        if (action.kind === "create") {
          if (response.status !== 202 || job.fileType !== action.format ||
              Object.entries(filters).some(([key, value]) => job.filters[key as keyof AnalyticsFilters] !== value)) throw new Error();
          delete requestIds.current[action.format];
          setCreated(previous => previous.includes(action.format) ? previous : [...previous, action.format]);
        } else if (job.id !== action.row.id) throw new Error();
        setJobs(previous => [job, ...(previous ?? []).filter(row => row.id !== job.id)].slice(0, 10));
        setNotice(t(`status.${job.status}`));
      }
    } catch {
      if (!controller.signal.aborted) setError(t(action.kind === "create" ? "uncertain" : "unavailable"));
    } finally {
      inFlight.current = null;
      setBusy(false);
    }
  }

  return <section aria-label={t("title")} className="min-w-0 rounded-xl border border-line p-3 text-sm md:p-4">
    <h2>
      <button type="button" className="text-left font-medium underline underline-offset-4" aria-expanded={open}
        aria-controls={panel} disabled={busy} onClick={() => {
          setOpen(!open);
          if (!open && !retryAfter) void run({ kind: "list" });
        }}>{open ? t("hide") : t("show")}</button>
    </h2>
    <div id={panel} hidden={!open} className="mt-3 space-y-3 [overflow-wrap:anywhere]">
      <p className="text-fg-muted">{t("intro")}</p>
      <p>{t("applied")} {summary(filters, zone)}</p>
      <div className="flex flex-wrap gap-2">
        {(["csv", "xlsx"] as const).map(format =>
          <Button key={format} type="button" disabled={locked || !jobs} onClick={() => void run({ kind: "create", format })}>
            {t(created.includes(format) ? "again" : "create", { format: format.toUpperCase() })}
          </Button>)}
        <Button type="button" disabled={locked} onClick={() => void run({ kind: "list" })}>{t("refresh")}</Button>
      </div>
      {error && <p role="alert" className="text-danger">{error} {retryAfter > 0 && t("retry", { seconds: retryAfter })}</p>}
      <p role="status" className="text-fg-muted">{busy ? t("checking") : notice}</p>
      {jobs && !jobs.length && !error && !notice && <p>{t("empty")}</p>}
      {jobs?.map(job => {
        const active = job.status === "queued" || job.status === "ready";
        const format = job.fileType.toUpperCase();
        return <article key={job.id} className="space-y-1 border-t border-line pt-3">
          <h3 className="font-medium">{format} · {t(`status.${job.status}`)}</h3>
          <p className="text-xs text-fg-muted">{summary(job.filters, job.timezone)}</p>
          <p className="text-xs">{t("created")} {timestamp(job.createdAt)}</p>
          {active && <p className="text-xs">{t(job.status === "ready" ? "until" : "queuedUntil")} {timestamp(job.expiresAt)}</p>}
          {job.status === "failed" && <p>{t("failedHint")}</p>}
          {active && <div className="flex flex-wrap gap-2 pt-1">
            {confirm === job.id ? <>
              <Button type="button" disabled={locked} onClick={() => void run({ kind: "discard", row: job })}>{t("confirm")}</Button>
              <Button type="button" disabled={locked} onClick={() => setConfirm("")}>{t("keep")}</Button>
            </> : <>
              <Button type="button" disabled={locked} onClick={() => void run({ kind: "status", row: job })}>{t("inspect")}</Button>
              {job.status === "ready" && <Button type="button" variant="primary" disabled={locked}
                onClick={() => void run({ kind: "file", row: job })}>{t("save", { format })}</Button>}
              <Button type="button" disabled={locked} onClick={() => setConfirm(job.id)}>{t(job.status === "ready" ? "remove" : "cancel")}</Button>
            </>}
          </div>}
        </article>;
      })}
    </div>
  </section>;
}

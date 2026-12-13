"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Field, Input, Select } from "@all/ui";
import {
  cancelServiceImport, checkServiceImport, confirmServices, listServiceImports, previewServices, readServiceColumns,
} from "@/lib/service-import-actions";
import { mapping, serviceFile, type Mapping, type ImportError, type ImportJob, type ServicePreview } from "@/lib/service-import";

const empty: Mapping = { name: "", price: "", duration: "" };
const btn = "h-auto min-h-10 max-w-full whitespace-normal py-1";
type Step = "headers" | "preview" | "confirm" | "list" | "status" | "cancel";

export function BackgroundServiceImport({ scope }: { scope: string }) {
  const t = useTranslations("serviceImport");
  const fmt = useFormatter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const requestId = useRef("");
  const inFlight = useRef(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [columns, setColumns] = useState<string[]>([]);
  const [fields, setFields] = useState<Mapping>(empty);
  // Only in memory, never in the URL, a hidden form control or browser storage.
  const [review, setReview] = useState<ServicePreview | null>(null);
  const [approved, setApproved] = useState(false);
  const [jobs, setJobs] = useState<ImportJob[] | null>(null);
  const [confirmCancel, setConfirmCancel] = useState("");
  const [error, setError] = useState<ImportError | null>(null);
  const [message, setMessage] = useState("");

  const date = (value: string) => fmt.dateTime(new Date(value), {
    timeZone: "UTC", dateStyle: "short", timeStyle: "medium",
  }) + " UTC";
  const valid = mapping.safeParse(fields).success;
  function invalidate() {
    requestId.current = "";
    setReview(null);
    setApproved(false);
    setError(null);
    setMessage("");
  }
  function reset(clear: boolean) {
    invalidate();
    if (clear && input.current) input.current.value = "";
    const file = input.current?.files?.[0];
    const accepted = file && serviceFile(file);
    if (accepted && !accepted.ok) {
      if (input.current) input.current.value = "";
      setError(accepted.reason);
    }
    setReady(!!accepted?.ok);
    setFields(empty);
    setColumns([]);
    setConfirmCancel("");
  }
  function fail(reason: ImportError) {
    if (reason === "session" || reason === "denied" || reason === "missing") {
      reset(true);
      setJobs(null);
    } else if (reason === "service_preview_expired" || reason === "service_import_conflict") {
      invalidate();
    } else if (reason === "already_imported" || reason === "cancelUnknown") {
      setJobs(null);
      reset(true);
    }
    setError(reason);
  }
  useEffect(() => {
    if (!review || busy) return;
    const timer = setTimeout(() => {
      setReview(null);
      setApproved(false);
      setError("service_preview_expired");
    }, Math.max(0, Date.parse(review.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [busy, review]);

  function update(job: ImportJob) {
    setJobs(rows => [job, ...(rows || []).filter(row => row.id !== job.id)].slice(0, 10));
    setMessage(t("status." + job.status));
  }
  async function run(step: Step, jobId?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    setError(null);
    setConfirmCancel("");
    try {
      if (step === "list") {
        const list = await listServiceImports(scope);
        if (!list.ok) return fail(list.reason);
        setJobs(list.data);
        return;
      }
      if (step === "status" || step === "cancel") {
        if (!jobId) return;
        const response = await (step === "cancel" ? cancelServiceImport : checkServiceImport)(scope, jobId);
        if (!response.ok) return fail(response.reason);
        update(response.data);
        return;
      }
      const file = input.current?.files?.[0];
      if (!file) return fail("unsupported_file");
      const accepted = serviceFile(file);
      if (!accepted.ok) return fail(accepted.reason);
      const data = new FormData();
      data.set("file", file);
      if (step === "headers") {
        const result = await readServiceColumns(scope, data);
        if (!result.ok) return fail(result.reason);
        setColumns(result.data);
        setMessage(t("headersReady"));
        return;
      }
      if (!valid) return fail("invalid_mapping");
      if (step === "preview" && !requestId.current) requestId.current = crypto.randomUUID();
      data.set("requestId", requestId.current);
      for (const [key, value] of Object.entries(fields)) if (value !== "") data.set(key, value);
      if (step === "preview") {
        setApproved(false);
        const result = await previewServices(scope, data);
        if (!result.ok) return fail(result.reason);
        setReview(result.data);
        setMessage(t("previewReady"));
        return;
      }
      if (!approved || !review || !requestId.current) return;
      data.set("previewToken", review.previewToken);
      data.set("confirm", "true");
      const result = await confirmServices(scope, data);
      if (!result.ok) return fail(result.reason);
      if (result.data.currency !== review.currency || result.data.count !== review.count) return fail("uncertain");
      reset(true);
      update(result.data);
    } catch {
      fail(step === "confirm" ? "uncertain" : step === "cancel" ? "cancelUnknown" : "unavailable");
    } finally { inFlight.current = false; setBusy(false); }
  }

  return <section aria-label={t("title")} className="min-w-0 rounded-lg border border-line p-4 text-sm [overflow-wrap:anywhere]">
    <h2>
      <button type="button" className="text-left font-semibold underline underline-offset-4"
        aria-expanded={open} aria-controls={id} disabled={busy} onClick={() => {
          setOpen(!open);
          reset(true);
          setJobs(null);
          if (!open) void run("list");
        }}>{t(open ? "hide" : "title")}</button>
    </h2>
    <div id={id} hidden={!open}>
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-3">
        <p>{t("intro")}</p>
        <p className="text-xs text-fg-muted">{t("requirements")}</p>
        <p className="text-xs text-fg-muted">{t("workbook")}</p>
        <Field label={t("file")} htmlFor={id + "-file"}>
          <Input id={id + "-file"} ref={input} accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" type="file" className="max-w-full min-w-0"
            disabled={busy || !jobs} onChange={() => reset(false)} />
        </Field>
        {columns.length === 0 ? <Button className={btn} type="button" disabled={!ready || busy}
          onClick={() => void run("headers")}>{t("readHeaders")}</Button> : <>
          <fieldset className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3" disabled={busy}>
            <legend className="mb-2 font-medium">{t("mapping")}</legend>
            {(["name", "price", "duration"] as const).map(key =>
              <Field key={key} label={t(key)} htmlFor={id + key}>
                <Select id={id + key} value={fields[key]} className="w-full min-w-0 max-w-full"
                  onChange={event => { invalidate(); setFields({ ...fields, [key]: event.target.value }); }}>
                  <option value="">{t(key === "duration" ? "none" : "select")}</option>
                  {columns.map((column, index) => <option value={index} key={index} disabled={!column}>
                    {index + 1}. {column || t("emptyHeader")}
                  </option>)}
                </Select>
              </Field>)}
          </fieldset>
          {fields.name && fields.price && !valid && <p role="alert" className="text-danger">{t("reason.invalid_mapping")}</p>}
          {!review && <Button className={btn} type="button" disabled={busy || !valid}
            onClick={() => void run("preview")}>{t("preview")}</Button>}
        </>}
        {review && <>
          <h3 className="font-semibold">{t("review", { count: review.count })}</h3>
          <p className="text-xs">{t("until")} {date(review.expiresAt)}</p>
          <ol tabIndex={0} aria-label={t("items")} className="max-h-60 min-w-0 overflow-y-auto rounded-lg border border-line">
            {review.items.map(row => <li key={row.row} className="border-b border-line p-2 last:border-0">
              <span className="font-medium">{t("row", { number: row.row })} · {row.name}</span>
              <p className="tabular-nums">{fmt.number(row.priceMin / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {review.currency}
                {" · "}{row.durationMin === null ? t("noDuration") : t("minutes", { count: row.durationMin })}</p>
            </li>)}
          </ol>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" disabled={busy} checked={approved}
              onChange={event => setApproved(event.target.checked)} />
            {t("consent", { count: review.count })}
          </label>
          <Button type="button" variant="primary" className={btn} disabled={busy || !approved}
            onClick={() => void run("confirm")}>{t("confirm")}</Button>
        </>}
        {ready && <Button type="button" className={btn} disabled={busy} onClick={() => reset(true)}>{t("reset")}</Button>}
        {error && <p role="alert" className="text-danger">{t("reason." + error)}</p>}
        <p role="status">{busy ? t("working") : message}</p>
        <h3 className="font-semibold">{t("jobs")}</h3>
        <Button type="button" disabled={busy} className={btn} onClick={() => void run("list")}>{t("refresh")}</Button>
        {!error && jobs?.length === 0 && <p>{t("empty")}</p>}
        {jobs?.map(job => <article key={job.id} className="space-y-2 rounded-lg border border-line p-3">
          <h4 className="font-semibold">{t("status." + job.status)}</h4>
          <p className="text-xs">{date(job.createdAt)} · {job.currency} · {t("count", { count: job.count })}</p>
          {job.status === "ready" && <p>{t("added", { count: job.createdCount })}</p>}
          {job.errorCode && <p>{t("reason." + job.errorCode)}</p>}
          {job.status === "queued" && <>
            <p className="text-xs">{t("deadline")} {date(job.expiresAt)}</p>
            <div className="flex flex-wrap gap-2">
              {confirmCancel === job.id ? <>
                <Button className={btn} type="button" disabled={busy} onClick={() => void run("cancel", job.id)}>{t("confirmCancel")}</Button>
                <Button className={btn} type="button" disabled={busy} onClick={() => setConfirmCancel("")}>{t("keep")}</Button>
              </> : <>
                <Button className={btn} type="button" disabled={busy} onClick={() => void run("status", job.id)}>{t("check")}</Button>
                <Button className={btn} type="button" disabled={busy} onClick={() => setConfirmCancel(job.id)}>{t("cancel")}</Button>
              </>}
            </div>
          </>}
        </article>)}
      </div>
    </div>
  </section>;
}

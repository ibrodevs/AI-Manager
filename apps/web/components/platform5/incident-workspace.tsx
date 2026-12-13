"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { z } from "zod";
import {
  components, createdResult, incident, pageResult, registration, severities, statuses, transition,
  type Incident, type IncidentPage,
} from "@/lib/platform-incidents";
import { IncidentCounters } from "./incident-counters";

const endpoint = "/api/platform-management/incidents";
const limit = 10;
const field = "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface px-2 text-sm";
const button = "inline-flex min-h-11 max-w-full items-center justify-center rounded-lg border border-line px-3 py-2 text-sm font-medium enabled:hover:bg-muted disabled:opacity-50";
const box = "min-w-0 space-y-3 rounded-xl border border-line p-4";
const filters = { status: "", component: "", severity: "", offset: 0 };
type Query = typeof filters;
type Load = "loading" | "denied" | "unavailable" | "limited" | IncidentPage;
type Notice = { text: "registered" | "changed" | "replayed"; row: Incident };

class RequestFailure extends Error {
  constructor(readonly status: number) { super("Incident request not confirmed"); }
}

async function request<T>(suffix: string, schema: z.ZodType<T>, method = "GET", body?: object) {
  const response = await fetch(endpoint + suffix, {
    method, cache: "no-store", credentials: "same-origin", redirect: "error", signal: AbortSignal.timeout(30_000),
    headers: { Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new RequestFailure(response.status);
  const payload = await response.json();
  return schema.parse(payload?.result);
}

function failure(error: unknown, write = false) {
  if (error instanceof RequestFailure) {
    if (error.status === 401 || error.status === 403) return "denied";
    if (error.status === 429) return "limited";
    if (write && (error.status === 409 || error.status === 404)) return "conflict";
    if (write && error.status === 400) return "invalid";
  }
  return write ? "unknownWrite" : "unavailable";
}

function Reason() {
  const t = useTranslations("platformIncidents");
  return <div className="min-w-0">
    <label className="text-sm">{t("reason")}
      <input name="reason" className={field} autoComplete="off" placeholder="OPS-12345" minLength={8} maxLength={150} required />
    </label>
    <p className="mt-1 text-xs text-fg-muted">{t("reasonHelp")}</p>
  </div>;
}

function Choice({ name, value, change }: {
  name: "status" | "component" | "severity";
  value?: string;
  change?: (v: string) => void;
}) {
  const t = useTranslations("platformIncidents");
  const choices = { status: statuses, component: components, severity: severities }[name];
  return <label className="min-w-0 text-sm">{t(name + "Label")}
    <select name={name} className={field} required={!change} value={value}
      onChange={change ? e => change(e.target.value) : undefined}>
      <option value="">{t(change ? "all" : "choose")}</option>
      {choices.map(key => <option key={key} value={key}>{t(name + "." + key)}</option>)}
    </select>
  </label>;
}

export function IncidentWorkspace({ allowedToManage }: { allowedToManage: boolean }) {
  const t = useTranslations("platformIncidents");
  const format = useFormatter();
  const [query, setQuery] = useState<Query>(filters);
  const [state, setState] = useState<Load>("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice>();
  const [pending, setPending] = useState(false);
  const saving = useRef(false);

  function load(next: Query, preserveMessage = false) {
    if (!preserveMessage) { setError(""); setNotice(undefined); }
    setState("loading");
    setQuery({ ...next });
  }
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String(query.offset) });
    for (const key of ["status", "component", "severity"] as const) if (query[key]) params.set(key, query[key]);
    void request("?" + params, pageResult).then(data => {
      if (live) setState(data);
    }).catch(error => {
      if (!live) return;
      const result = failure(error);
      setState(result === "denied" || result === "limited" ? result : "unavailable");
    });
    return () => { live = false; };
  }, [query]);

  const canManage = allowedToManage && typeof state === "object" && state.canManage;
  async function mutate(event: FormEvent<HTMLFormElement>, row?: Incident) {
    event.preventDefault();
    if (!canManage || saving.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setNotice(undefined);
    setError("");
    saving.current = true;
    setPending(true);
    try {
      if (row) {
        const next = row.status === "open" ? "in_progress" : "resolved";
        const change = transition.safeParse({ status: next, version: row.version, reason: fields.get("reason") });
        if (!change.success || (next === "resolved" && fields.get("confirm") !== "on")) {
          setError("invalid"); return;
        }
        const updated = await request("/" + row.id, incident, "PATCH", change.data);
        if (updated.id !== row.id || updated.signalKey !== row.signalKey || updated.status !== next || updated.version !== row.version + 1) {
          throw new RequestFailure(502);
        }
        setNotice({ text: "changed", row: updated });
      } else {
        const payload = registration.safeParse(Object.fromEntries(fields));
        if (!payload.success) { setError("invalid"); return; }
        const { incident: saved, replayed } = await request("", createdResult, "POST", payload.data);
        if (saved.signalKey !== payload.data.signalKey || saved.component !== payload.data.component ||
          saved.severity !== payload.data.severity || (!replayed && saved.status !== "open")) {
          throw new RequestFailure(502);
        }
        setNotice({ text: replayed ? "replayed" : "registered", row: saved });
      }
      form.reset();
      load(row ? { ...query, offset: 0 } : filters, true);
    } catch (error) {
      const key = failure(error, true);
      if (key === "denied") setState("denied");
      else {
        setError(key);
        if (key === "conflict") load(query, true);
      }
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  if (state === "denied") return <p role="alert">{t("denied")}</p>;
  const ready = typeof state === "object" ? state : null;
  const stamp = (iso: string) => <time dateTime={iso}>
    {format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" })}
  </time>;
  return <div className="space-y-5" aria-busy={pending || state === "loading"}>
    {notice && <p role="status">{t(notice.text, { key: notice.row.signalKey, status: t("status." + notice.row.status) })}</p>}
    {error && <p role="alert" className="text-danger">{t(error)}</p>}
    {pending && <p role="status">{t("saving")}</p>}
    {state === "loading" && <p role="status">{t("loading")}</p>}
    {typeof state === "string" && state !== "loading" && <>
      <p role="alert">{t(state)}</p>
      <button type="button" className={button} onClick={() => load(query)}>{t("retry")}</button>
    </>}
    {ready && <>
      <IncidentCounters values={ready.counters} />
      {canManage ? <details className={box}>
        <summary className="cursor-pointer font-medium">{t("create")}</summary>
        <form aria-label={t("create")} onSubmit={e => void mutate(e)}>
          <fieldset className="min-w-0 space-y-3" disabled={pending}>
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
              <label className="min-w-0 text-sm">{t("signalKey")}
                <input name="signalKey" className={field} autoComplete="off" maxLength={16} required placeholder="INC-12345" />
                <span className="text-xs text-fg-muted">{t("keyHelp")}</span>
              </label>
              <Choice name="component" /><Choice name="severity" />
            </div>
            <Reason />
            <button className={button}>{t("register")}</button>
          </fieldset>
        </form>
      </details> : <p role="note" className="text-sm">{t("readOnly")}</p>}
      <fieldset className={box} disabled={pending}>
        <legend className="px-1 font-medium">{t("filters")}</legend>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
          {(["status", "component", "severity"] as const).map(key => <Choice key={key} name={key} value={query[key]}
            change={value => load({ ...query, offset: 0, [key]: value })} />)}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => load(filters)}>{t("reset")}</button>
          <button type="button" className={button} onClick={() => load(query)}>{t("refresh")}</button>
        </div>
      </fieldset>
      {!ready.items.length ? <p role="status">{t(ready.counters.total ? "noMatches" : "empty")}</p>
        : <h2 className="text-lg font-semibold">{t("count", { count: format.number(ready.total) })}</h2>}
      {ready.items.map(row => <article aria-label={row.signalKey} className={box} key={row.id}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{row.signalKey}</h3>
          <span className="rounded-full border border-line px-3 py-1 text-sm">{t("status." + row.status)}</span>
        </div>
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div><dt className="text-fg-muted">{t("componentLabel")}</dt><dd>{t("component." + row.component)}</dd></div>
          <div><dt className="text-fg-muted">{t("severityLabel")}</dt><dd>{t("severity." + row.severity)}</dd></div>
          <div><dt className="text-fg-muted">{t("created")}</dt><dd>{stamp(row.createdAt)}</dd></div>
          <div><dt className="text-fg-muted">{t("updated")}</dt><dd>{stamp(row.updatedAt)}</dd></div>
          {row.resolvedAt && <div><dt className="text-fg-muted">{t("resolved")}</dt><dd>{stamp(row.resolvedAt)}</dd></div>}
        </dl>
        {canManage && row.status !== "resolved" && <form onSubmit={e => void mutate(e, row)}>
          <fieldset disabled={pending} className="min-w-0 space-y-3">
            <Reason />
            {row.status === "in_progress" && <label className="flex items-start gap-2 text-sm">
              <input name="confirm" type="checkbox" required />{t("confirm", { key: row.signalKey })}
            </label>}
            <button className={button}>{t(row.status === "open" ? "take" : "resolve")}</button>
          </fieldset>
        </form>}
      </article>)}
      {(query.offset > 0 || ready.nextOffset !== null) && <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={pending || !query.offset}
          onClick={() => load({ ...query, offset: Math.max(query.offset - limit, 0) })}>{t("previous")}</button>
        <button type="button" className={button} disabled={pending || ready.nextOffset === null}
          onClick={() => load({ ...query, offset: ready.nextOffset ?? 0 })}>{t("next")}</button>
      </div>}
    </>}
  </div>;
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  audiences, defaults, orders, sameSettings, settings, update, type Preferences, type Settings,
} from "@/lib/incident-settings";
import { reason } from "@/lib/platform-incidents";

const endpoint = "/api/platform-management/control/settings";
const card = "min-w-0 space-y-4 rounded-xl border border-line p-4";
const button = "inline-flex min-h-11 max-w-full items-center justify-center rounded-lg border border-line px-3 py-2 text-sm font-medium enabled:hover:bg-muted disabled:opacity-50";
const field = "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface px-2 text-sm";

type State = "loading" | "loadFailed" | "denied" | Settings;
type Problem = "" | "conflict" | "invalid" | "mfa" | "uncertain";

function values(row: Settings): Preferences {
  const { incidentPreviewEnabled, incidentPreviewAudience, incidentPreviewLimit, incidentOrder } = row;
  return { incidentPreviewEnabled, incidentPreviewAudience, incidentPreviewLimit, incidentOrder };
}

async function read(): Promise<State> {
  try {
    const response = await fetch(endpoint, {
      cache: "no-store", credentials: "same-origin", redirect: "error", signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401 || response.status === 403) return "denied";
    if (!response.ok) return "loadFailed";
    return settings.parse((await response.json())?.result);
  } catch { return "loadFailed"; }
}

export function IncidentSettings({ allowedToManage }: { allowedToManage: boolean }) {
  const t = useTranslations("incidentSettings");
  const format = useFormatter();
  const router = useRouter();
  const [state, setState] = useState<State>("loading");
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<"saved" | "restored">();

  useEffect(() => {
    let live = true;
    void read().then(value => { if (live) setState(value); });
    return () => { live = false; };
  }, [reload]);

  function refresh() {
    setState("loading");
    setNotice(undefined);
    setReload(n => n + 1);
  }

  if (state === "loading") return <p role="status">{t("loading")}</p>;
  if (state === "denied") return <p role="alert">{t("denied")}</p>;
  if (state === "loadFailed") return <>
    <p role="alert">{t("loadFailed")}</p>
    <button className={button} onClick={refresh}>{t("refresh")}</button>
  </>;

  return <>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">
      <span data-testid="settings-version">{t("version", { version: state.version })}</span>
      {state.updatedAt ? <time dateTime={state.updatedAt}>
        {t("updated", { time: format.dateTime(new Date(state.updatedAt), { dateStyle: "medium", timeStyle: "short" }) })}
      </time> : <span>{t("original")}</span>}
    </div>
    {notice && <p role="status">{t(notice, { version: state.version })}</p>}
    {allowedToManage && state.canManage
      ? <SettingsForm current={state} key={state.version} refresh={refresh}
        dismiss={() => setNotice(undefined)} deny={() => setState("denied")}
        saved={(row, restored) => {
          setState(row); setNotice(restored ? "restored" : "saved");
          router.refresh();
        }} />
      : <div className={card}>
        <p role="note">{t("readOnly")}</p>
        <dl aria-label={t("details")} className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-fg-muted">{t("enabled")}</dt><dd>{t(state.incidentPreviewEnabled ? "on" : "off")}</dd></div>
          <div><dt className="text-fg-muted">{t("audience")}</dt><dd>{t(state.incidentPreviewAudience)}</dd></div>
          <div><dt className="text-fg-muted">{t("limit")}</dt><dd>{format.number(state.incidentPreviewLimit)}</dd></div>
          <div><dt className="text-fg-muted">{t("order")}</dt><dd>{t(state.incidentOrder)}</dd></div>
        </dl>
        <button type="button" className={button} onClick={refresh}>{t("refresh")}</button>
      </div>}
    <Link href="/platform" className="inline-block text-sm underline">{t("dashboard")}</Link>
  </>;
}

function SettingsForm({ current, refresh, saved, deny, dismiss }: {
  current: Settings; refresh: () => void; saved: (row: Settings, restored: boolean) => void;
  deny: () => void; dismiss: () => void;
}) {
  const t = useTranslations("incidentSettings");
  const [draft, setDraft] = useState(() => values(current));
  const [basis, setBasis] = useState("");
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>("");
  const saving = useRef(false);
  const needsRefresh = problem === "conflict" || problem === "uncertain";
  const blocked = busy || needsRefresh || problem === "mfa";
  const next = reset ? defaults : draft;
  const changed = !sameSettings(next, current);
  const validReason = reason.safeParse(basis).success;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || !changed || saving.current) return;
    const command = update.safeParse({ ...next, version: current.version, reason: basis });
    if (!command.success) { setProblem("invalid"); return; }
    saving.current = true; setBusy(true); setProblem(""); dismiss();
    try {
      const response = await fetch(endpoint, {
        method: "PATCH", credentials: "same-origin", cache: "no-store", redirect: "error",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(command.data),
        signal: AbortSignal.timeout(20_000),
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 403 && payload?.code === "recent_mfa_required") { setProblem("mfa"); return; }
      if (response.status === 401 || response.status === 403) { deny(); return; }
      if (response.status === 409) { setProblem("conflict"); return; }
      if (response.status === 400) { setProblem("invalid"); return; }
      const result = settings.safeParse(payload?.result);
      if (!response.ok || !result.success || result.data.version !== current.version + 1 ||
          !sameSettings(result.data, next)) {
        setProblem("uncertain"); return;
      }
      saved(result.data, reset);
    } catch {
      setProblem("uncertain");
    } finally {
      saving.current = false; setBusy(false);
    }
  }

  return <form aria-label={t("details")} className={card} onSubmit={submit} onChange={dismiss}>
    <fieldset disabled={blocked || reset} className="grid min-w-0 grid-cols-1 gap-4 text-sm sm:grid-cols-2">
      <label className="flex items-start gap-2 sm:col-span-2">
        <input type="checkbox" className="mt-1" checked={draft.incidentPreviewEnabled}
          onChange={e => setDraft({ ...draft, incidentPreviewEnabled: e.target.checked })} />
        {t("enabled")}
      </label>
      <label className="min-w-0">{t("audience")}
        <select className={field} value={draft.incidentPreviewAudience}
          onChange={e => setDraft({ ...draft, incidentPreviewAudience: e.target.value as Preferences["incidentPreviewAudience"] })}>
          {audiences.map(key => <option key={key} value={key}>{t(key)}</option>)}
        </select>
      </label>
      <label className="min-w-0">{t("limit")}
        <select className={field} value={draft.incidentPreviewLimit}
          onChange={e => setDraft({ ...draft, incidentPreviewLimit: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="min-w-0">{t("order")}
        <select className={field} value={draft.incidentOrder}
          onChange={e => setDraft({ ...draft, incidentOrder: e.target.value as Preferences["incidentOrder"] })}>
          {orders.map(key => <option key={key} value={key}>{t(key)}</option>)}
        </select>
      </label>
      <p className="self-end text-sm text-fg-muted">{t("orderHint")}</p>
    </fieldset>
    {reset && <p className="rounded-lg border border-line p-3 text-sm">{t("resetHint")}</p>}
    <label className="block text-sm">{t("reason")}
      <input className={field} disabled={blocked} autoComplete="off" value={basis} required minLength={8} maxLength={150}
        placeholder="OPS-12345" aria-invalid={!!basis && !validReason}
        onChange={e => { setBasis(e.target.value); setProblem(""); }} />
    </label>
    <p className="text-xs text-fg-muted">{t("auditHint")} {t("mfaHint")}</p>
    {problem && <p role="alert" className="text-danger">{t(problem)}</p>}
    {needsRefresh && <button type="button" className={button} onClick={refresh}>{t("refresh")}</button>}
    <div className="flex flex-wrap gap-2">
      <button className={button} type="submit" disabled={blocked || !changed || !validReason}>
        {t(busy ? "saving" : reset ? "confirm" : "save")}
      </button>
      <button className={button} type="button" disabled={blocked || sameSettings(current, defaults)}
        onClick={() => { dismiss(); setReset(!reset); setBasis(""); setProblem(""); }}>
        {t(reset ? "cancel" : "reset")}
      </button>
    </div>
  </form>;
}

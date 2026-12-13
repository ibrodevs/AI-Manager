"use client";

import Link from "next/link";
import { useFormatter } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { button, box, DemoError, field, type DemoSession, type Template } from "./contract";
import { DemoSummary, TemplateView } from "./view";
import { DEMO_IMPORT_PATH, DEMO_WORKSPACES_PATH, identityLink } from "@/lib/identity-return";
import { demoErrorKey, useDemoText } from "./localized";
import { loadCatalogue, readDemo } from "./public-data";

type Discovery = { enabled: boolean; templates: Template[] };
type ActionName = "switch_role" | "create_lead" | "create_booking" | "finish" | "approve_result_link" | "revoke_result_link" | "revoke";

export function DemoExperience() {
  const { t, sample, roleName } = useDemoText();
  const format = useFormatter();
  const [attempt, setAttempt] = useState(0);
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const [session, setSession] = useState<DemoSession | null>(null);
  const [role, setRole] = useState("");
  const [slotId, setSlot] = useState("");
  const [yourBusiness, setYourBusiness] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [resultLink, setResultLink] = useState("");
  const [expiry, setExpiry] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);
  const retry = useRef<{ fingerprint: string; requestId: string } | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([
      loadCatalogue(),
      readDemo("session").catch(err => {
        if (err instanceof DemoError && (err.status === 404 || err.status === 410)) return null;
        throw err;
      }),
    ]).then(([s, current]) => {
      if (!live) return;
      setDiscovery(s);
      setSession(current?.session ?? null);
      setRole(current?.session.role || s.templates[0]?.slug || "");
    }).catch(err => { if (live) setError(demoErrorKey(err)); }).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [attempt]);
  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => setExpiry(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session]);

  const valid = !!session && session.state !== "revoked" && Date.parse(session.expiresAt) > expiry;
  const seconds = session && valid ? Math.ceil((Date.parse(session.expiresAt) - expiry) / 1000) : 0;
  const template = valid ? session.template : discovery?.templates.find(t => t.slug === role);
  const clearPrivate = () => { setAccessCode(""); setResultLink(""); retry.current = null; };
  async function execute<T>(handler: () => Promise<T>, apply: (data: T) => void) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(""); setNotice("");
    try { apply(await handler()); }
    catch (error) {
      setError(demoErrorKey(error, yourBusiness && !valid));
      if (error instanceof DemoError && ["demo_session_unavailable", "demo_session_expired"].includes(error.code ?? "")) {
        setSession(null); clearPrivate();
      }
    } finally { busyRef.current = false; setBusy(false); }
  }
  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = yourBusiness
      ? { role, mode: "your_business", sourceUrl: String(form.get("sourceUrl") ?? ""), sourceConfirmed: form.get("sourceConfirmed") === "on" }
      : { role, mode: "template" };
    void execute(() => readDemo("sessions", payload), data => {
      clearPrivate(); setSession(data.session); setRole(data.session.role); setSlot("");
      const returned = data.session.accessCode;
      if (returned) setAccessCode(returned);
      setExpiry(Date.now()); setNotice("started");
    });
  }
  function action(action: ActionName, values: object = {}) {
    const operation = { action, ...values };
    const fingerprint = JSON.stringify(operation);
    const requestId = retry.current?.fingerprint === fingerprint ? retry.current.requestId : crypto.randomUUID();
    void execute(async () => {
      retry.current = { fingerprint, requestId };
      try {
        const data = await readDemo("session/actions", { ...operation, requestId });
        retry.current = null;
        return data;
      } catch (e) {
        if (!(e instanceof DemoError && (e.status === 0 || e.status >= 500))) retry.current = null;
        throw e;
      }
    }, data => {
      setSession(data.session);
      if (action === "switch_role") setSlot("");
      if (action === "approve_result_link") {
        if (!data.resultToken || data.session.resultLinkStatus !== "prepared_only") {
          setResultLink("");
          setError("shareFailed");
          return;
        }
        const link = new URL("/demo/web/result", window.location.origin);
        link.hash = data.resultToken;
        setResultLink(link.toString());
      } else if (action === "revoke_result_link" || action === "revoke") {
        setResultLink("");
      }
      if (action === "revoke") clearPrivate();
      setNotice(action);
    });
  }

  async function copyResult() {
    try { await navigator.clipboard.writeText(resultLink); setNotice("copied"); }
    catch { setNotice("copyFailed"); }
  }

  return <div className="mt-8 grid min-w-0 grid-cols-1 gap-5">
    {error && <p role="alert" className="break-words border-l-4 border-red-400 pl-3">{t("error." + error)}</p>}
    {notice && <p role="status">{t("notice." + notice)}</p>}
    {busy && <p role="status">{t("pending")}</p>}
    {ready && !discovery && <button type="button" className={button} onClick={() => {
      setError(""); setReady(false); setAttempt(n => n + 1);
    }}>{t("retry")}</button>}
    {!ready && <p role="status">{t("loading")}</p>}
    {ready && discovery && !discovery.enabled && <p role="status">{t("disabled")}</p>}
    {ready && discovery?.enabled && !discovery.templates.length && <p role="status">{t("empty")}</p>}
    {ready && discovery?.enabled && !!discovery.templates.length && !valid && <>
      {session && session.state !== "revoked" && <p role="status">{t("expired")}</p>}
      <form method="post" className={box} onSubmit={start} aria-label={t("startHeading")}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <legend className="text-xl font-semibold">{t("startHeading")}</legend>
          <label className="block space-y-2">{t("roleLabel")}
            <select className={field} value={role} onChange={e => setRole(e.target.value)} required>
              {discovery.templates.map(t => <option className="bg-black" key={t.slug} value={t.slug}>{roleName(t.slug)}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={yourBusiness} onChange={e => setYourBusiness(e.target.checked)} /> {t("yourBusiness")}</label>
          {yourBusiness && <div className="space-y-3">
            <p>{t("domainHint")}</p>
            <label className="block space-y-2">{t("siteAddress")}
              <input name="sourceUrl" type="url" className={field} required maxLength={240} placeholder="https://clinic.example.invalid" autoComplete="off" />
            </label>
            <label className="flex items-start gap-2"><input name="sourceConfirmed" type="checkbox" required /> {t("domainConsent")}</label>
          </div>}
          <button className={button} type="submit">{t("start")}</button>
        </fieldset>
      </form>
    </>}
    {valid && session && <>
      <section className={box} aria-label={t("sessionStatus")} data-testid="demo-session">
        <h2 className="text-xl font-semibold">{session.state === "active" ? t("sessionActive") : t("sessionFinished")}</h2>
        <p>{t("expiry")} <time dateTime={session.expiresAt}>{format.dateTime(new Date(session.expiresAt), { dateStyle: "short", timeStyle: "medium" })}</time>. {t("remaining", { minutes: Math.floor(seconds / 60), seconds: seconds % 60 })}</p>
        {session.mode === "your_business" && <>
          <p className="break-all">{t("domain", { url: session.sourceUrl ?? "" })}</p>
          <p data-testid="demo-review">{t("reviewTitle", { status: t("review." + session.reviewStatus) })}</p>
          {accessCode ? <div className="space-y-2">
            <label className="block">{t("reviewCode")}<input readOnly value={accessCode} className={field} autoComplete="off" /></label>
            <p>{t("codeHint")}</p>
          </div> : <p>{t("codeHidden")}</p>}
          <button type="button" className={button} disabled={busy} onClick={() => { void execute(() => readDemo("session"), data => setSession(data.session)); }}>{t("checkStatus")}</button>
          <p>{t("transferHint")}</p>
          <div className="flex flex-wrap gap-3">
            <Link className={button} href={identityLink("/register", DEMO_IMPORT_PATH)}>{t("createAccount")}</Link>
            <Link className={button} href={DEMO_WORKSPACES_PATH}>{t("existingAccount")}</Link>
          </div>
        </>}
        {session.state === "active" && <div className="space-y-4">
          <form method="post" className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); action("switch_role", { role }); }}>
            <label className="block min-w-0 grow">{t("newRole")}<select className={field} value={role} onChange={e => setRole(e.target.value)}>
              {discovery?.templates.map(t => <option className="bg-black" key={t.slug} value={t.slug}>{roleName(t.slug)}</option>)}
            </select></label>
            <button disabled={busy || role === session.role} className={button}>{t("switchRole")}</button>
          </form>
          <button className={button} disabled={busy || !!session.lead} type="button" onClick={() => action("create_lead")}>{t("createLead")}</button>
          <form method="post" className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); action("create_booking", { slotId }); }}>
            <label className="block min-w-0 grow">{t("slot")}<select className={field} value={slotId} disabled={!session.template.slots.length} onChange={e => setSlot(e.target.value)} required>
              <option className="bg-black" value="">{t(session.template.slots.length ? "pickSlot" : "noSlots")}</option>
              {session.template.slots.map(slot => <option className="bg-black" key={slot.id} value={slot.id}>{sample(slot.label)} · {sample(slot.service)}</option>)}
            </select></label>
            <button disabled={busy || !slotId || !!session.booking} className={button}>{t("createBooking")}</button>
          </form>
          <button className={button} disabled={busy} type="button" onClick={() => action("finish")}>{t("finish")}</button>
        </div>}
        <button className={button} disabled={busy} type="button" onClick={() => action("revoke")}>{t("close")}</button>
      </section>
      <DemoSummary session={session} />
      {session.state === "finished" && <section className={box} aria-label={t("shareTitle")}>
        <h2 className="text-xl font-semibold">{t("shareTitle")}</h2>
        <p>{t("shareHint")}</p>
        {session.resultLinkStatus === "prepared_only" ? <>
          <Link className="underline" href="/demo/web/result">{t("openResult")}</Link>
          {!resultLink && <p>{t("shareMissing")}</p>}
          {resultLink && <div className="space-y-2">
            <label className="block">{t("link")}<input readOnly value={resultLink} className={field} autoComplete="off" /></label>
            <button className={button} type="button" onClick={() => { void copyResult(); }}>{t("copy")}</button>
          </div>}
          <button className={button} type="button" disabled={busy} onClick={() => action("revoke_result_link")}>{t("revokeLink")}</button>
        </> : <form method="post" className="space-y-3" onSubmit={e => { e.preventDefault(); action("approve_result_link", { consent: true }); }}>
          <label className="flex items-start gap-2"><input type="checkbox" required /> {t("shareConsent")}</label>
          <button className={button} disabled={busy} type="submit">{t("prepare")}</button>
        </form>}
      </section>}
    </>}
    {discovery?.enabled && template && <TemplateView template={template} />}
  </div>;
}

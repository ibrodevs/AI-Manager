"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Field, Input, Select } from "@all/ui";
import {
  pending, operations, type Attempt, type Card, type Detail, type Mapping, type Mutation, type Problem, type Source,
} from "@/lib/sync";
import { readSync, reloadJournal, syncAction } from "@/lib/sync-actions";

const btn = "h-auto min-h-10 max-w-full whitespace-normal py-1";
const block = "grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-line p-3 sm:p-4";
type Step = { action: "open"; card: Card } | { action: "refresh" } | { action: "preview"; mapping: Mapping } | Mutation;

function Outcome({ row }: { row: Attempt }) {
  const t = useTranslations("sync");
  const waiting = row.status === "awaiting_external" && row.reason === "reviewedRead";
  const label = t("status." + (waiting ? "waitingRead" : row.status === "retry" && row.reason !== "readFailed" ? "notRepeated" : row.status));
  const reason = row.status === "unknown" ? "uncertain" : row.status === "unverified" ? "other" : row.reason;
  return <>
    <strong>{label}</strong>
    {row.status !== "processing" && <p className="text-fg-muted">{t("reason." + reason)}</p>}
  </>;
}

export function SyncPanel({ scope, initial }: { scope: string; initial: Card[] }) {
  const t = useTranslations("sync");
  const calendar = useTranslations("calendar.status");
  const fmt = useFormatter();
  const id = useId();
  const lock = useRef(false);
  const events = useRef(new Map<string, string>());
  const [cards, setCards] = useState(initial);
  const [card, setCard] = useState<Card | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [target, setTarget] = useState("");
  const [local, setLocal] = useState("");
  const [remote, setRemote] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [confirm, setConfirm] = useState("");

  const date = (value: string) => fmt.dateTime(new Date(value), { dateStyle: "short", timeStyle: "medium", timeZone: "UTC" }) + " UTC";
  function label(source: Source) {
    if (card?.entity === "lead") return source.label.replace(/^Заявка №/, t("lead") + " №");
    const [start, state] = source.label.split(" · ");
    return start && Number.isFinite(Date.parse(start))
      ? date(start) + (state && ["held", "booked", "cancelled", "done", "no_show", "blocked"].includes(state) ? " · " + calendar(state) : "")
      : t("appointment");
  }

  const clear = useCallback(() => {
    setDetail(null);
    setSources([]);
    setLocal("");
    setRemote("");
    setTarget("");
    setPreview("");
    setConfirm("");
    setNotice("");
    setProblem(null);
    setRemaining(0);
  }, []);

  const fail = useCallback((issue: Problem) => {
    if (issue === "session" || issue === "denied") {
      clear();
      setCards([]);
      setCard(null);
      events.current.clear();
    }
    setProblem(issue);
    setRemaining(0);
    setPreview("");
    setNotice("");
  }, [clear]);

  function update(row: Detail) {
    setDetail(row);
    const summary = { provider: row.provider, entity: row.entity, target: row.target,
      state: row.state, revision: row.revision, verified: row.verified, externalDelivery: row.externalDelivery };
    setCard(summary);
    setCards(values => values.map(c => c.provider === row.provider ? summary : c));
  }

  // Read only and bounded. Stop on an error, a manual operation, or a change of
  // provider. Pending setup is not evidence of an authorised external connection.
  useEffect(() => {
    if (!detail || busy || preview || problem || confirm || remaining <= 0 ||
        !detail.mappings.some(({ latestAttempt: a }) => a && (pending(a) || (a.status === "retry" && !a.notified)))) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const result = await reloadJournal(scope, detail.provider);
        if (stale || lock.current) return;
        if (!result.ok) return fail(result.error);
        update(result.data);
        setRemaining(value => value - 1);
      } catch { if (!stale && !lock.current) fail("unavailable"); }
    }, 2500);
    return () => { stale = true; clearTimeout(timer); };
  }, [scope, detail, busy, preview, problem, confirm, remaining, fail]);

  async function run(step: Step) {
    const active = step.action === "open" ? step.card : card;
    if (lock.current || !active) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    setProblem(null);
    setPreview("");
    setConfirm("");
    const key = active.provider;
    const read = step.action === "open" || step.action === "preview" || step.action === "refresh";
    let attemptId: string | undefined;
    try {
      if (!read) {
        const result = await syncAction(scope, key, step);
        if (!result.ok) return fail(result.error);
        attemptId = result.data?.id;
      }
      const result = await readSync(scope, key, !read || active.state !== "not_configured");
      if (!result.ok) return fail(!read && result.error === "unavailable" ? "uncertain" : result.error);
      const row = result.data.detail;
      setSources(result.data.sources);
      if (!row) return;
      update(row);
      setTarget(row.target);
      setRemaining(6);
      if (step.action === "preview") {
        const old = step.mapping;
        const current = row.mappings.find(m => m.id === old.id);
        if (row.state !== "prepared" || row.revision !== active.revision || row.target !== active.target ||
            !current || !operations(current).retry || current.latestAttempt?.id !== old.latestAttempt?.id ||
            old.localId !== current.localId || old.remoteId !== current.remoteId || old.remoteVersion !== current.remoteVersion ||
            !result.data.sources.some(s => s.id === current.localId)) return fail("changed");
        setPreview(current.id);
      } else if (step.action === "attempt") {
        // HTTP 201 may itself mean a conflict. Render the verified row, never a
        // success message based on the transport status or the presence of a plan.
        if (!attemptId || !row.history.some(item => item.id === attemptId)) return fail("uncertain");
      } else if (step.action === "map") {
        setLocal("");
        setRemote("");
        setNotice(t("mapped"));
      } else if (step.action === "review") {
        const current = row.mappings.find(m => m.id === step.mappingId);
        if (!current || row.revision <= step.expectedRevision) return fail("uncertain");
        if (!operations(current).reviewed) setNotice(t("reviewed"));
      } else if (step.action === "unmap") setNotice(t("unmapped"));
    } catch { fail(read ? "unavailable" : "uncertain"); }
    finally { lock.current = false; setBusy(false); }
  }

  function prepare(mapping: Mapping, retry = false) {
    if (!detail || !card || lock.current) return;
    const allowed = operations(mapping);
    if (retry ? !allowed.retry || preview !== mapping.id : !allowed.plan) return;
    const retryOf = retry ? mapping.latestAttempt?.id : undefined;
    const key = [card.provider, mapping.id, detail.revision, retryOf || mapping.latestAttempt?.id || "first", retry].join(":");
    const eventId = events.current.get(key) ?? crypto.randomUUID();
    events.current.set(key, eventId);
    void run({ action: "attempt", mappingId: mapping.id, expectedRevision: detail.revision, eventId, retryOf });
  }

  const blocked = busy || !!problem;
  const editable = detail?.state === "prepared";
  return <section className="grid min-w-0 grid-cols-1 gap-4 text-sm [overflow-wrap:anywhere]">
    <p className="text-fg-muted">{t("intro")}</p>
    {cards.length > 0 && <Field label={t("system")} htmlFor={id + "-system"}>
      <Select id={id + "-system"} className="h-10" disabled={busy} value={card?.provider ?? ""} onChange={e => {
        const chosen = cards.find(c => c.provider === e.target.value) ?? null;
        clear();
        setCard(chosen);
        if (chosen) void run({ action: "open", card: chosen });
      }}>
        <option value="">{t("choose")}</option>
        {cards.map(c => <option key={c.provider} value={c.provider}>{t("name." + c.provider)}</option>)}
      </Select>
    </Field>}
    {!cards.length && !problem && <p>{t("noSystems")}</p>}
    {problem && <p role="alert" className="text-danger">{t("error." + problem)}
      {card && <Button className={btn + " mt-2"} disabled={busy} onClick={() => void run({ action: "refresh" })}>{t("reload")}</Button>}
    </p>}
    {card && <>
      <section className={block}>
        <h2 className="font-semibold">{t("name." + card.provider)}</h2>
        <p role="status">{t("state." + card.state)}</p>
        <p className="text-xs text-fg-muted">{t("required." + card.provider)}</p>
        <Field label={t("target")} htmlFor={id + "-target"}>
          <Input id={id + "-target"} className="h-10" disabled={blocked} value={target} maxLength={120}
            placeholder={t("noSecrets")} onChange={e => setTarget(e.target.value)} />
        </Field>
        <Button className={btn + " justify-self-start"} disabled={blocked || !target.trim()}
          onClick={() => void run({ action: "setup", target: target.trim() })}>{t("save")}</Button>
      </section>
      {detail && editable && <>
        <section className={block}>
          <h2 className="font-semibold">{t("mapping")}</h2>
          {!sources.length && <p>{t("noSources")}</p>}
          <Field label={t("object")} htmlFor={id + "-object"}>
            <Select id={id + "-object"} className="h-10" disabled={blocked} value={local} onChange={e => setLocal(e.target.value)}>
              <option value="">{t("chooseObject")}</option>
              {sources.map(s => <option key={s.id} value={s.id}>{label(s)}</option>)}
            </Select>
          </Field>
          <Field label={t("remote")} htmlFor={id + "-remote"}>
            <Input id={id + "-remote"} className="h-10" disabled={blocked} value={remote} maxLength={120} onChange={e => setRemote(e.target.value)} />
          </Field>
          <Button className={btn + " justify-self-start"} disabled={blocked || !local || !remote.trim()}
            onClick={() => void run({ action: "map", localId: local, remoteId: remote.trim() })}>{t("map")}</Button>
          {notice && <p role="status">{notice}</p>}
        </section>
        {detail.mappings.map(m => {
          const a = m.latestAttempt;
          const allowed = operations(m);
          const obj = sources.find(s => s.id === m.localId);
          return <article key={m.id} className={block} aria-label={m.remoteId}>
            <h3 className="font-semibold">{obj ? label(obj) : t("unlisted")}</h3>
            <p>{t("target")}: {detail.target}<br />{t("remote")}: {m.remoteId}</p>
            {m.entity === "lead" && <Link prefetch={false} className="underline" href={"/app/leads?open=" + m.localId}>{t("openLead")}</Link>}
            {allowed.reviewed ? <p role="status">{t("reviewed")}</p> : a && <div role={["conflict", "retry", "unknown", "blocked", "failed", "error", "unverified"].includes(a.status) ? "alert" : "status"}>
              <p className="text-xs text-fg-muted">{t("last")}</p><Outcome row={a} />
            </div>}
            {allowed.retry && (preview === m.id ?
              <section className={block} aria-label={t("reviewRead")}>
                <p>{t("onlyRead", { target: detail.target, remote: m.remoteId })}</p>
                <Button variant="primary" className={btn} disabled={blocked} onClick={() => prepare(m, true)}>{t("confirmRead")}</Button>
                <Button className={btn} disabled={busy} onClick={() => setPreview("")}>{t("cancel")}</Button>
              </section> :
              <Button className={btn} disabled={blocked} onClick={() => void run({ action: "preview", mapping: m })}>{t("reviewRead")}</Button>)}
            <div className="flex flex-wrap gap-2">
              {allowed.plan && <Button variant="primary" className={btn} disabled={blocked} onClick={() => prepare(m)}>{t("plan")}</Button>}
              {allowed.review && <Button className={btn} disabled={blocked} onClick={() => void run({
                action: "review", mappingId: m.id, expectedRevision: detail.revision, remoteVersion: m.remoteVersion,
              })}>{t("review")}</Button>}
              {allowed.remove && (confirm === m.id ? <>
                <Button variant="danger" className={btn} disabled={blocked} onClick={() => void run({ action: "unmap", mappingId: m.id })}>{t("confirmRemove")}</Button>
                <Button className={btn} disabled={busy} onClick={() => setConfirm("")}>{t("cancel")}</Button>
              </> : <Button variant="ghost" className={btn} disabled={blocked}
                onClick={() => { setPreview(""); setConfirm(m.id); }}>{t("unmap")}</Button>)}
            </div>
          </article>;
        })}
      </>}
      {detail && <section className={block} aria-label={t("history")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t("history")}</h2>
          <Button className={btn} disabled={busy} onClick={() => void run({ action: "refresh" })}>{t("refresh")}</Button>
        </div>
        {problem ? <p>{t("stale")}</p> : !detail.history.length ? <p>{t("empty")}</p> :
          <ol className="divide-y divide-line">{detail.history.map(row => {
            const m = detail.mappings.find(x => x.id === row.mappingId);
            return <li key={row.id} className="space-y-1 py-3">
              <p className="text-xs text-fg-muted"><time dateTime={row.createdAt}>{date(row.createdAt)}</time>{m && " · " + m.remoteId}</p>
              <Outcome row={row} />
              {row.notified && <Link prefetch={false} className="block underline" href="/app/notifications">{t("notified")}</Link>}
            </li>;
          })}</ol>}
      </section>}
      {editable && <div className="flex flex-wrap gap-2">
        {confirm === "disconnect" ? <>
          <Button className={btn} variant="danger" disabled={blocked} onClick={() => void run({ action: "disconnect" })}>{t("confirmDisconnect")}</Button>
          <Button className={btn} disabled={busy} onClick={() => setConfirm("")}>{t("cancel")}</Button>
        </> : <Button className={btn} variant="ghost" disabled={blocked} onClick={() => { setPreview(""); setConfirm("disconnect"); }}>{t("disconnect")}</Button>}
      </div>}
    </>}
  </section>;
}

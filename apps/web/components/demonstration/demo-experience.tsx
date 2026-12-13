"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { button, box, dateLabel, DemoError, demoFetch, field, reviewLabels, type DemoSession, type Template } from "./contract";
import { DemoSummary, TemplateView, templateRole } from "./view";
import { DEMO_IMPORT_PATH, DEMO_WORKSPACES_PATH, identityLink } from "@/lib/identity-return";
import { demoToken } from "@/lib/demonstration-routes";

type Discovery = { enabled: boolean; templates: Template[] };
type SessionEnvelope = { session: DemoSession; accessCode?: string; resultToken?: string };
type ActionName = "switch_role" | "create_lead" | "create_booking" | "finish" | "approve_result_link" | "revoke_result_link" | "revoke";
const msg = (error: unknown) => error instanceof Error ? error.message : "Не удалось выполнить действие.";

export function DemoExperience() {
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
      demoFetch<Discovery>("templates"),
      demoFetch<SessionEnvelope>("session").catch(err => {
        if (err instanceof DemoError && (err.status === 404 || err.status === 410)) return null;
        throw err;
      }),
    ]).then(([s, current]) => {
      if (!live) return;
      setDiscovery(s);
      setSession(current?.session ?? null);
      setRole(current?.session.role || s.templates[0]?.slug || "");
    }).catch(err => { if (live) setError(msg(err)); }).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);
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
      setError(msg(error));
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
    void execute(() => demoFetch<SessionEnvelope>("sessions", "POST", payload), data => {
      clearPrivate(); setSession(data.session); setRole(data.session.role); setSlot("");
      const returned = data.accessCode ?? (data.session as DemoSession & { accessCode?: string }).accessCode;
      if (returned) setAccessCode(returned);
      setExpiry(Date.now()); setNotice("Тестовая сессия началась.");
    });
  }
  function action(action: ActionName, values: object = {}) {
    const operation = { action, ...values };
    const fingerprint = JSON.stringify(operation);
    const requestId = retry.current?.fingerprint === fingerprint ? retry.current.requestId : crypto.randomUUID();
    void execute(async () => {
      retry.current = { fingerprint, requestId };
      try {
        const data = await demoFetch<SessionEnvelope>("session/actions", "POST", { ...operation, requestId });
        retry.current = null;
        return data;
      } catch (e) {
        if (!(e instanceof DemoError && (e.status === 0 || e.status >= 500))) retry.current = null;
        throw e;
      }
    }, data => {
      setSession(data.session);
      if (action === "switch_role") setSlot("");
      if (action === "approve_result_link" && data.resultToken && demoToken.test(data.resultToken)) {
        const link = new URL("/demo/web/result", window.location.origin);
        link.hash = data.resultToken;
        setResultLink(link.toString());
      } else if (action === "revoke_result_link" || action === "revoke") {
        setResultLink("");
      }
      if (action === "revoke") clearPrivate();
      const messages: Record<ActionName, string> = {
        switch_role: "Роль изменена.", create_lead: "Демо-заявка создана.", create_booking: "Демо-запись создана.",
        finish: "Сессия завершена.", approve_result_link: "Ссылка подготовлена. Сообщение не отправлено.",
        revoke_result_link: "Доступ по ссылке отозван.", revoke: "Тестовая сессия закрыта.",
      };
      setNotice(messages[action]);
    });
  }

  async function copyResult() {
    try { await navigator.clipboard.writeText(resultLink); setNotice("Ссылка скопирована. Сообщение не отправлено."); }
    catch { setNotice("Не удалось скопировать автоматически. Выделите ссылку в поле."); }
  }

  return <div className="mt-8 grid gap-5">
    {error && <p role="alert" className="break-words border-l-4 border-red-400 pl-3">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!ready && <p role="status">Загружаем веб-демо…</p>}
    {ready && discovery && (!discovery.enabled || !discovery.templates.length) && <p role="status">Веб-демо сейчас недоступно. Звонки и сообщения не отправляются.</p>}
    {ready && discovery?.enabled && !!discovery.templates.length && !valid && <>
      {session && session.state !== "revoked" && <p role="status">Срок тестовой сессии истёк. Её результат и код больше недоступны.</p>}
      <form method="post" className={box} onSubmit={start} aria-label="Начать демосессию">
        <fieldset disabled={busy} className="space-y-4">
          <legend className="text-xl font-semibold">Начать демосессию</legend>
          <label className="block space-y-2">Демо-роль
            <select className={field} value={role} onChange={e => setRole(e.target.value)} required>
              {discovery.templates.map(t => <option className="bg-black" key={t.slug} value={t.slug}>{templateRole[t.slug] || t.companyName}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={yourBusiness} onChange={e => setYourBusiness(e.target.checked)} /> Режим «Ваш бизнес»</label>
          {yourBusiness && <div className="space-y-3">
            <p>Будет сохранён только домен. Мы не загружаем сайт и не используем AI. Для тестирования используйте вымышленный домен и не вводите личные сведения.</p>
            <label className="block space-y-2">Адрес сайта компании
              <input name="sourceUrl" type="url" className={field} required maxLength={240} placeholder="https://clinic.example.invalid" autoComplete="off" />
            </label>
            <label className="flex items-start gap-2"><input name="sourceConfirmed" type="checkbox" required /> У меня есть разрешение использовать этот сайт. Я не передаю личные данные.</label>
          </div>}
          <button className={button} type="submit">Начать тестовую сессию</button>
        </fieldset>
      </form>
    </>}
    {valid && session && <>
      <section className={box} aria-label="Состояние тестовой сессии" data-testid="demo-session">
        <h2 className="text-xl font-semibold">{session.state === "active" ? "Тестовая сессия открыта" : "Тестовая сессия завершена"}</h2>
        <p>Истекает <time dateTime={session.expiresAt}>{dateLabel(session.expiresAt)}</time>. Осталось {Math.floor(seconds / 60)} мин. {seconds % 60} сек.</p>
        {session.mode === "your_business" && <>
          <p className="break-all">Домен для ручной проверки: {session.sourceUrl}</p>
          <p data-testid="demo-review">Ручная проверка: {reviewLabels[session.reviewStatus]}</p>
          {accessCode ? <div className="space-y-2">
            <label className="block">Код ручной проверки<input readOnly value={accessCode} className={field} autoComplete="off" /></label>
            <p>Код показывается один раз. Сохраните его для ручной проверки и последующего переноса владельцем компании. В URL его нет.</p>
          </div> : <p>Код повторно не показывается.</p>}
          <button type="button" className={button} disabled={busy} onClick={() => { void execute(() => demoFetch<SessionEnvelope>("session"), data => setSession(data.session)); }}>Проверить статус вручную</button>
          <p>После одобрения владелец может выбрать свою компанию и вручную перенести сведения по коду.</p>
          <div className="flex flex-wrap gap-3">
            <Link className={button} href={identityLink("/register", DEMO_IMPORT_PATH)}>Создать аккаунт и продолжить перенос</Link>
            <Link className={button} href={DEMO_WORKSPACES_PATH}>Продолжить с существующим аккаунтом</Link>
          </div>
        </>}
        {session.state === "active" && <div className="space-y-4">
          <form method="post" className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); action("switch_role", { role }); }}>
            <label className="block min-w-0 grow">Новая роль<select className={field} value={role} onChange={e => setRole(e.target.value)}>
              {discovery?.templates.map(t => <option className="bg-black" key={t.slug} value={t.slug}>{templateRole[t.slug] || t.companyName}</option>)}
            </select></label>
            <button disabled={busy || role === session.role} className={button}>Сменить роль</button>
          </form>
          <button className={button} disabled={busy || !!session.lead} type="button" onClick={() => action("create_lead")}>Создать демо-заявку</button>
          <form method="post" className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); action("create_booking", { slotId }); }}>
            <label className="block min-w-0 grow">Демонстрационный слот<select className={field} value={slotId} onChange={e => setSlot(e.target.value)} required>
              <option className="bg-black" value="">Выберите слот</option>
              {session.template.slots.map(slot => <option className="bg-black" key={slot.id} value={slot.id}>{slot.label} · {slot.service}</option>)}
            </select></label>
            <button disabled={busy || !slotId || !!session.booking} className={button}>Создать демо-запись</button>
          </form>
          <button className={button} disabled={busy} type="button" onClick={() => action("finish")}>Завершить демосессию</button>
        </div>}
        <button className={button} disabled={busy} type="button" onClick={() => action("revoke")}>Закрыть и отозвать доступ</button>
      </section>
      <DemoSummary session={session} />
      {session.state === "finished" && <section className={box} aria-label="Ссылка на результат">
        <h2 className="text-xl font-semibold">Ссылка на результат</h2>
        <p>После согласия можно скопировать ссылку и передать её самостоятельно. Мы не отправляем письма, SMS и сообщения. Ссылка действует до закрытия или истечения сессии.</p>
        {session.resultLinkStatus === "prepared_only" ? <>
          <Link className="underline" href="/demo/web/result">Открыть результат</Link>
          {!resultLink && <p>Ссылка не хранится в браузере. Чтобы скопировать новую, отзовите прежнюю и подтвердите согласие снова.</p>}
          {resultLink && <div className="space-y-2">
            <label className="block">Готовая ссылка<input readOnly value={resultLink} className={field} autoComplete="off" /></label>
            <button className={button} type="button" onClick={() => { void copyResult(); }}>Скопировать ссылку</button>
          </div>}
          <button className={button} type="button" disabled={busy} onClick={() => action("revoke_result_link")}>Отозвать ссылку</button>
        </> : <form method="post" className="space-y-3" onSubmit={e => { e.preventDefault(); action("approve_result_link", { consent: true }); }}>
          <label className="flex items-start gap-2"><input type="checkbox" required /> Разрешаю открыть вымышленный результат по временной ссылке.</label>
          <button className={button} disabled={busy} type="submit">Подготовить ссылку</button>
        </form>}
      </section>}
    </>}
    {template && <TemplateView template={template} />}
  </div>;
}

"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ChevronLeft, ChevronRight, Loader2, Upload, CircleAlert, Car, Scissors, Stethoscope, Smile, Wrench, Hospital } from "lucide-react";
import { Button, Field, Input, cn, toast } from "@all/ui";
import { completeness, missingRequired, type FieldValues } from "@all/dialog";
import { publishQuestionnaire, runQuestionCheck, setField, submitModeration } from "@/lib/actions";
import { requestAiMode } from "@/lib/ai-mode-client";
import type { LaunchState } from "@/lib/data/types";
import { ALL_FIELDS, STEP_FIELDS, isFilled, isRequired, stepDone } from "@/lib/onboarding";
import { formatDateTime } from "@/lib/format";
import { FieldEditor } from "../knowledge/field-editor";
import { TestCall } from "../assistant/test-call";

const SPHERES = [
  { key: "autoservice", icon: Car }, { key: "salon", icon: Scissors }, { key: "clinic", icon: Stethoscope },
  { key: "dental", icon: Smile }, { key: "service", icon: Wrench }, { key: "polyclinic", icon: Hospital },
] as const;

export function OnboardingView({ step, fields: initial, counts, greeting, launch }: { step: number; fields: FieldValues; counts: { services: number; staff: number; faq: number }; greeting: string; launch: LaunchState | null }) {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const te = useTranslations("enums");
  const router = useRouter();
  const [fields, setFields] = React.useState(initial);
  const steps = t.raw("steps") as string[];
  const index = completeness(fields, counts);
  const missing = missingRequired(fields, counts).filter((m) => m.key === "services" || m.key === "faq" || isRequired(m.key, launch));

  // Черновик сохраняется после паузы в наборе. Запросы идут по одному, поэтому старое значение не перезапишет новое.
  const queue = React.useRef(new Map<string, unknown>());
  const chain = React.useRef<Promise<void>>(Promise.resolve());
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const failed = React.useRef(new Map<string, { value: unknown; error: string }>());
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState<"idle" | "saving" | "saved">("idle");
  const flush = React.useCallback(async () => {
    clearTimeout(timer.current);
    chain.current = chain.current.then(async () => {
      while (queue.current.size) {
        setSaving("saving");
        const [k, v] = queue.current.entries().next().value!;
        queue.current.delete(k);
        const r = await setField(k, v === "" ? null : v).catch(() => ({ ok: false as const, error: tc("errorTitle") }));
        if (r.ok) failed.current.delete(k); else failed.current.set(k, { value: v, error: r.error });
        setErrors(Object.fromEntries([...failed.current].map(([key, f]) => [key, f.error])));
      }
      setSaving((s) => (failed.current.size ? "idle" : s === "saving" ? "saved" : s));
    });
    await chain.current;
    return failed.current.size === 0;
  }, [tc]);
  React.useEffect(() => () => { void flush(); }, [flush]);
  const update = (k: string, v: unknown) => {
    setFields((f) => ({ ...f, [k]: v }));
    queue.current.set(k, v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 600);
  };
  /** «Далее» не уводит с шага, пока сервер не принял значения; назад и выход доступны всегда */
  const leave = async (e: React.MouseEvent, href: string, strict = false) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // открыть в новой вкладке
    e.preventDefault();
    for (const [k, f] of failed.current) if (!queue.current.has(k)) queue.current.set(k, f.value);
    const ok = await flush();
    if (!ok && strict) { toast.error([...failed.current.values()][0]!.error); return; }
    router.push(href);
    router.refresh();
  };
  const stepRequired = (STEP_FIELDS[step] ?? []).filter((k) => isRequired(k, launch));
  const canNext = step === 1 ? !!fields["company.sphere"] : stepRequired.every((k) => isFilled(fields[k]));
  const skipped = (STEP_FIELDS[step] ?? []).filter((k) => !isRequired(k, launch) && !fields[k]);

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-app lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_380px]">
      <aside className="flex flex-col border-r border-line max-lg:hidden">
        <div className="flex h-11 items-center gap-2 border-b border-line px-3 text-[13px] font-medium">
          <span className="flex size-6 items-center justify-center rounded-[6px] bg-accent font-display text-[11px] font-semibold text-accent-fg">A</span>{t("title")}
        </div>
        <div className="border-b border-line px-3 py-3">
          <div className="flex items-baseline justify-between"><span className="text-xs text-fg-muted">Индекс анкеты</span><span className="font-display text-xl tabular-nums">{index}%</span></div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-active"><div className="h-full rounded-full bg-fg" style={{ width: `${index}%` }} /></div>
        </div>
        <ol className="flex-1 p-1.5">
          {steps.map((s, i) => {
            const n = i + 1;
            const done = stepDone(n, fields, counts.services, launch);
            return (
              <li key={s}><Link href={`/onboarding/${n}`} onClick={(e) => leave(e, `/onboarding/${n}`)} aria-current={n === step ? "step" : undefined} data-done={!!done} className={cn("flex h-8 items-center gap-2 rounded-[8px] px-2 text-[13px]", n === step ? "bg-active text-fg" : "text-fg-muted hover:bg-hover")}>
                <span className={cn("flex size-4 items-center justify-center rounded-full border text-[9px] tabular-nums", done ? "border-fg bg-fg text-bg" : "border-line-strong")}>{done ? <Check className="size-2.5" /> : n}</span>{s}
              </Link></li>
            );
          })}
        </ol>
        <Link href="/app" onClick={(e) => leave(e, "/app")} className="border-t border-line px-3 py-2.5 text-xs text-fg-muted hover:text-fg">{t("exit")}</Link>
      </aside>

      <main className="flex min-h-0 flex-col">
        <header className="flex h-11 shrink-0 items-center gap-3 border-b border-line px-4">
          <span className="text-xs tabular-nums text-fg-faint">{step} / {steps.length}</span>
          <h1 className="font-display text-base font-semibold tracking-[-0.01em]">{steps[step - 1]}</h1>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-fg-muted" role="status">
            {saving === "saving" ? <><Loader2 className="size-3 animate-spin" />{t("saving")}</> : saving === "saved" ? <><Check className="size-3" />{t("saved")}</> : null}
          </span>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 xl:px-8">
          {Object.keys(errors).length > 0 && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-[10px] border border-line bg-danger-bg px-3 py-2 text-xs text-danger"><CircleAlert className="mt-0.5 size-3.5 shrink-0" />
              <ul>{Object.entries(errors).map(([k, e]) => <li key={k}>{t("notSaved", { fields: ALL_FIELDS.find((f) => f.key === k)?.label ?? k })} — {e}</li>)}</ul>
            </div>
          )}
          {step === 1 && (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
              {SPHERES.map(({ key, icon: Icon }) => (
                <button key={key} onClick={() => update("company.sphere", key)} className={cn("flex h-24 flex-col items-start justify-between rounded-[12px] border p-3 text-left", fields["company.sphere"] === key ? "border-fg-muted bg-active" : "border-line hover:border-line-strong")}>
                  <Icon className="size-5 text-fg-secondary" /><span className="text-[13px] font-medium">{t(`spheres.${key}`)}</span>
                </button>
              ))}
            </div>
          )}
          {step === 2 && <ImportStep onOpen={leave} />}
          {STEP_FIELDS[step] && (
            <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
              {STEP_FIELDS[step]!.map((k) => {
                const def = ALL_FIELDS.find((f) => f.key === k)!;
                return <FieldEditor key={k} def={def} value={fields[k]} onChange={(v) => update(k, v)} disabled={false} levelLabel={te(`level.${def.level}`)} levelFull={te(`levelFull.${def.level}`)} />;
              })}
            </div>
          )}
          {step === 5 && (
            <div className="flex flex-col gap-3">
              <p className="text-[13px] text-fg-muted">Блок 3 анкеты — табличный редактор: вставьте прайс из Excel целиком.</p>
              <p className="text-[13px]">Сейчас услуг: <span className="tabular-nums">{counts.services}</span></p>
              <Link href="/app/knowledge/services" onClick={(e) => leave(e, "/app/knowledge/services")} className="inline-flex h-8 w-fit items-center rounded-full bg-accent px-3 text-[13px] font-medium text-accent-fg">Открыть редактор услуг</Link>
            </div>
          )}
          {step === 8 && <CheckStep index={index} missing={missing} />}
          {step === 9 && <NumberStep />}
          {step === 10 && <ModerationStep launch={launch} index={index} missing={missing.length} beforeSend={flush} />}
          {skipped.length > 0 && <p className="mt-4 text-xs text-fg-faint">{t("fill")}: {skipped.map((k) => ALL_FIELDS.find((f) => f.key === k)?.label).join(", ")}</p>}
        </div>
        <footer className="flex h-14 shrink-0 items-center gap-2 border-t border-line px-4">
          {step > 1 && <Link href={`/onboarding/${step - 1}`} onClick={(e) => leave(e, `/onboarding/${step - 1}`)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line-strong px-3 text-[13px] hover:bg-hover"><ChevronLeft className="size-4" />{tc("back")}</Link>}
          {!canNext && <span className="text-xs text-fg-muted">{t("required")}</span>}
          {step < steps.length && (
            <Link href={canNext ? `/onboarding/${step + 1}` : "#"} aria-disabled={!canNext} onClick={(e) => { if (canNext) void leave(e, `/onboarding/${step + 1}`, true); else e.preventDefault(); }}
              className={cn("ml-auto inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3 text-[13px] font-medium text-accent-fg", !canNext && "pointer-events-none opacity-50")}>{tc("next")}<ChevronRight className="size-4" /></Link>
          )}
        </footer>
      </main>

      <aside className="flex min-h-0 flex-col border-l border-line max-xl:hidden">
        <div className="flex h-11 shrink-0 items-center border-b border-line px-3 text-[13px] font-medium">{t("checkNow")}</div>
        {step >= 3 ? <TestCall greeting={String(fields["style.greeting"] ?? greeting)} /> : <p className="p-4 text-xs text-fg-muted">{t("testFromStep")}</p>}
      </aside>
    </div>
  );
}

/** Автоматического разбора сайтов нет: показываем это прямо и предлагаем рабочие способы */
function ImportStep({ onOpen }: { onOpen: (e: React.MouseEvent, href: string) => void }) {
  const t = useTranslations("onboarding");
  const href = "/app/knowledge/services";
  return (
    <div className="flex max-w-xl flex-col gap-3" data-testid="onboarding-import">
      <p className="text-[13px] font-medium">{t("importTitle")}</p>
      <p className="text-[13px] text-fg-muted">{t("importText")}</p>
      <Link href={href} onClick={(e) => onOpen(e, href)} className="inline-flex h-8 w-fit items-center gap-2 rounded-full border border-line-strong px-3 text-[13px] hover:bg-hover"><Upload className="size-4" />{t("importOpen")}</Link>
    </div>
  );
}

/** Публикация → отправка → статус. Состояние только с сервера, успех — после его ответа */
function ModerationStep({ launch, index, missing, beforeSend }: { launch: LaunchState | null; index: number; missing: number; beforeSend: () => Promise<boolean> }) {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  if (!launch) return <p className="text-[13px] text-fg-muted">{t("serverOnly")}</p>;
  const { status, reason, submittedAt, history } = launch.moderation;
  const act = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done?: string) => {
    if (pending) return;
    setPending(true); setError(undefined);
    try {
      if (!(await beforeSend())) return;
      const r = await fn();
      if (!r.ok) { setError(r.error); return; }
      if (done) toast.success(done);
      router.refresh();
    } catch { setError(t("sendFailed")); } finally { setPending(false); }
  };
  const canPublish = missing === 0 && index >= launch.threshold;
  return (
    <div className="flex max-w-xl flex-col gap-3" data-testid="onboarding-moderation" data-status={status}>
      {status === "approved" && <p className="text-[13px]">{t("approved")}</p>}
      {status === "queued" && <p className="text-[13px]">{t("queued", { date: submittedAt ? formatDateTime(submittedAt) : "" })}</p>}
      {status === "returned" && <p className="text-[13px] text-warning">{t("returned")}{reason ? ` ${reason}` : ""}</p>}
      {status === "rejected" && <p className="text-[13px] text-danger">{t("rejected")}{reason ? ` ${reason}` : ""}</p>}
      {status !== "approved" && status !== "rejected" && <p className="text-[13px] text-fg-muted">{t("moderationEta")}</p>}
      {(status === "none" || status === "returned") && <>
        {missing > 0 && <p className="text-xs text-warning">Не заполнено обязательных полей: {missing}</p>}
        {(!launch.published || status === "returned") && <>
          {!launch.published && <p className="text-xs text-fg-muted">{t("publishFirst", { threshold: launch.threshold, index })}</p>}
          <Button className="w-fit" disabled={!canPublish} loading={pending} onClick={() => act(publishQuestionnaire)}>{t("publish")}</Button>
        </>}
        <Button variant="primary" className="w-fit" disabled={!launch.published} loading={pending} onClick={() => act(submitModeration, t("sent"))}>{t("moderation")}</Button>
      </>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      {history.length > 0 && (
        <section className="mt-3 border-t border-line pt-3" data-testid="moderation-history">
          <h2 className="mb-2 text-xs text-fg-muted">{t("history")}</h2>
          <ul className="flex flex-col gap-2">{history.map((h) => (
            <li key={h.submittedAt} className="text-[13px]">{formatDateTime(h.decidedAt ?? h.submittedAt)} · {t(`historyStatus.${h.status}`)}{h.version ? ` · v${h.version}` : ""}{h.reason && <span className="block text-xs text-fg-muted">{h.reason}</span>}</li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}

function CheckStep({ index, missing }: { index: number; missing: ReturnType<typeof missingRequired> }) {
  const [res, setRes] = React.useState<{ question: string; cannot: boolean; field: string }[]>();
  const [pending, start] = React.useTransition();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline gap-3"><span className="font-display text-4xl font-medium tabular-nums tracking-[-0.035em]">{index}%</span><span className="text-xs text-fg-muted">индекс полноты</span></div>
      <Button variant="primary" className="w-fit" loading={pending} onClick={() => start(async () => { const r = await runQuestionCheck(); if (r.ok) setRes(r.data); else toast.error(r.error); })}>Проверить 30 вопросами</Button>
      {res && <p className="text-[13px]">По черновику анкеты есть ответ на {res.filter((r) => !r.cannot).length} из {res.length}</p>}
      <ul className="flex flex-col">
        {[...missing.map((m) => ({ label: m.label, href: `/app/knowledge?block=${m.block}` })), ...(res ?? []).filter((r) => r.cannot).map((r) => ({ label: `Нет ответа: ${r.question}`, href: r.field === "faq" ? "/app/knowledge/faq" : "/app/knowledge" }))].map((x) => (
          <li key={x.label}><Link href={x.href} className="flex h-8 items-center gap-2 border-b border-line text-[13px] hover:bg-hover"><span className="size-1.5 rounded-full bg-warning" />{x.label}</Link></li>
        ))}
      </ul>
    </div>
  );
}

function NumberStep() {
  const t = useTranslations("onboarding");
  const ta = useTranslations("ai");
  const [kind, setKind] = React.useState<"forward" | "platform">("forward");
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <p className="text-xs text-fg-muted">{t("forwardTitle")}</p>
      <div className="grid grid-cols-2 gap-2">
        {(["forward", "platform"] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={cn("rounded-[12px] border p-3 text-left text-[13px]", kind === k ? "border-fg-muted bg-active" : "border-line")}>{k === "forward" ? t("forward") : t("platformNumber")}</button>
        ))}
      </div>
      {kind === "forward" ? (
        <p className="text-[13px] text-fg-muted">Для подключения нужен сервисный номер, направленный на SIP-сервер. После его назначения настройте переадресацию у своего оператора связи и проверьте входящий звонок. Пока номер не назначен, переадресацию не включайте.</p>
      ) : <p className="text-[13px] text-fg-muted">Сервисный номер появится здесь после подключения телефонной линии.</p>}
      <Field label="Режим приёма AI">
        <div className="flex gap-1.5">{(["on", "leads_only"] as const).map((m) => <Button key={m} size="sm" onClick={async () => { const r = await requestAiMode(m).catch(() => ({ ok: false as const, error: ta("requestFailed") })); if (r) { if (r.ok) toast(ta(m)); else toast.error(r.error); } }}>{ta(m)}</Button>)}</div>
      </Field>
      <Input readOnly value="Тестовый звонок на номер станет доступен после модерации" className="text-fg-muted" />
    </div>
  );
}

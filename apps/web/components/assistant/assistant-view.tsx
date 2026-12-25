"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Lock, PhoneCall, Play, Plus, X } from "lucide-react";
import { Button, Field, Input, PageHeader, Pill, Section, Select, Textarea, cn, toast } from "@all/ui";
import type { AssistantSettings, PhoneNumber } from "@/lib/data/types";
import type { Plan } from "@all/types";
import { updateAssistant, updateNumber } from "@/lib/actions";
import { formatPhone } from "@/lib/format";
import { disclosesAi } from "@/lib/text-patterns";
import { SaveBar } from "../shell/save-bar";
import { TestCall } from "./test-call";
import { WorkerCall } from "./worker-call";

const VOICES = ["aigul", "dana", "timur", "ermek"] as const;
const MODES = ["leads", "consult", "booking", "semi"] as const;
// Выбранное — синим, как открытая запись в списке
const PICKED = "border-focus bg-info-bg";

export function AssistantView({ settings, numbers, plan, members, canEdit, canBilling, autoTest, engine, workerCall }: {
  settings: AssistantSettings; numbers: PhoneNumber[]; plan: Plan; members: { userId: string; name: string }[]; canEdit: boolean; canBilling: boolean; autoTest: boolean;
  engine: { llm: boolean; model?: string; mock: boolean; pending?: boolean };
  /** Разговор через LiveKit; undefined — у этого источника данных голосового воркера нет. */
  workerCall?: { available: boolean; reason?: string };
}) {
  const t = useTranslations("assistant");
  const tw = useTranslations("workerCall");
  const tc = useTranslations("common");
  const router = useRouter();
  const [testMode, setTestMode] = React.useState<"browser" | "worker">("browser");
  // На телефоне тест свёрнут в строку: экран открывают ради настроек. На широком экране он всегда справа
  const [testOpen, setTestOpen] = React.useState(autoTest);
  const [live, setLive] = React.useState(false);
  const testId = React.useId();
  const [saved, setSaved] = React.useState(settings);
  const [s, setS] = React.useState(settings);
  const [pending, start] = React.useTransition();
  const set = <K extends keyof AssistantSettings>(k: K, v: AssistantSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  // Сравниваем с сохранённым: вернули как было — сохранять нечего
  const patch = Object.fromEntries((Object.keys(s) as (keyof AssistantSettings)[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(saved[k])).map((k) => [k, s[k]])) as Partial<AssistantSettings>;
  const changes = Object.keys(patch).length;
  const disclosureOk = disclosesAi(s.greeting);

  const save = () => start(async () => {
    const pronunciation = patch.pronunciation?.filter((p) => p.word.trim() || p.say.trim());
    const r = await updateAssistant({ ...patch, ...(pronunciation && { pronunciation }) });
    if (!r.ok) { toast.error(r.error); return; }
    const next = pronunciation ? { ...s, pronunciation } : s;
    setS(next); setSaved(next); toast(t("saved")); router.refresh();
  });
  const preview = (text: string) => {
    window.speechSynthesis?.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = "ru-RU"; u.rate = s.speed;
    window.speechSynthesis?.speak(u);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} />
      {!canEdit && <div className="flex min-h-9 shrink-0 items-center bg-neutral px-4 py-1.5 text-[13px] text-fg-secondary">{t("readOnly")}</div>}
      {/* Широкий экран — форма и тест рядом; уже 1024 px всё складывается в один поток, который прокручивается целиком */}
      <div className="flex min-h-0 flex-1 flex-col max-lg:overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_360px] min-[87.5rem]:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 max-lg:shrink-0 lg:min-h-0 lg:overflow-y-auto">
          <div className={cn("max-w-[960px] px-4 pt-5 xl:px-6", !canEdit && "pb-5")}>
            <fieldset disabled={!canEdit} className="contents">
              <Section title={t("voice")} about={t("voiceAbout")}>
                {VOICES.map((v) => (
                  <div key={v} className={cn("flex items-center rounded-[var(--radius-card)] border pr-2.5 transition-colors", s.voice === v ? PICKED : "border-line enabled:hover:border-line-strong has-[button:enabled:hover]:border-line-strong")}>
                    <button type="button" aria-pressed={s.voice === v} onClick={() => set("voice", v)} className="min-w-0 flex-1 rounded-[var(--radius-card)] py-2.5 pl-3.5 pr-2 text-left disabled:cursor-not-allowed">
                      <span className="block text-sm font-semibold">{t(`voices.${v}.name`)}</span>
                      <span className="block text-xs text-fg-muted">{t(`voices.${v}.desc`)}</span>
                    </button>
                    <button type="button" aria-label={`${t("voiceListen")}: ${t(`voices.${v}.name`)}`} title={t("voiceListen")} onClick={() => preview(s.greeting)}
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-active enabled:hover:bg-accent enabled:hover:text-accent-fg max-lg:size-9"><Play className="size-3 fill-current" aria-hidden /></button>
                  </div>
                ))}
                <Field label={`${t("speed")}: ${s.speed.toFixed(2)}×`} className="col-span-full"><input type="range" min={0.8} max={1.3} step={0.05} value={s.speed} onChange={(e) => set("speed", Number(e.target.value))} className="h-5 w-full max-w-[260px] accent-[var(--accent)]" /></Field>
                <Dictionary words={s.pronunciation} onChange={(v) => set("pronunciation", v)} />
              </Section>

              <Section title={t("intro")} about={t("introAbout")}>
                {/* Имя короче прощания: у каждого поля ширина по содержимому */}
                <div className="col-span-full grid grid-cols-1 gap-3 @min-[440px]:grid-cols-[2fr_3fr]">
                  <Field label={t("name")}><Input value={s.name} onChange={(e) => set("name", e.target.value)} /></Field>
                  <Field label={t("farewell")}><Input value={s.farewell} onChange={(e) => set("farewell", e.target.value)} /></Field>
                </div>
                <Field label={t("greeting")} className="col-span-full" error={disclosureOk ? undefined : t("requiredDisclosure")}>
                  <Textarea rows={3} value={s.greeting} onChange={(e) => set("greeting", e.target.value)} aria-invalid={!disclosureOk} />
                </Field>
                {/* Требование, а не подсказка: поэтому подложка, как у «ключ показывается один раз» */}
                <p className="col-span-full rounded-[var(--radius-card)] bg-warning-bg px-3.5 py-2.5 text-[13px] text-pretty text-warning">{t("greetingHint")}</p>
              </Section>

              <Section title={t("salesScript")} about={t("salesScriptHint")}>
                <Field label={t("salesScriptText")} className="col-span-full" aside={<span className="ml-auto font-mono text-[11px] text-fg-muted">{(s.salesScript ?? "").length}/2000</span>}>
                  <Textarea rows={6} maxLength={2000} value={s.salesScript ?? ""} placeholder={t("salesScriptPlaceholder")} onChange={(e) => set("salesScript", e.target.value)} />
                </Field>
              </Section>

              <Section title={t("mode")} about={t("modeAbout")}>
                {MODES.map((m) => {
                  const inPlan = plan.modes.includes(m);
                  const laterPhase = m === "booking" || m === "semi";
                  const locked = !inPlan || laterPhase;
                  const on = s.mode === m;
                  return (
                    <div key={m} className={cn("col-span-full rounded-[var(--radius-card)] border", on ? PICKED : "border-line")}>
                      <button type="button" disabled={locked} aria-pressed={on} onClick={() => set("mode", m)}
                        className="flex w-full items-start gap-2.5 rounded-[var(--radius-card)] px-3.5 py-2.5 text-left enabled:hover:bg-hover disabled:cursor-not-allowed">
                        <span aria-hidden className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border", on ? "border-accent bg-accent text-accent-fg" : "border-line-strong")}>{on && <Check className="size-3" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-sm font-semibold">{t(`modes.${m}`)}{locked && <Lock className="size-3.5 text-fg-muted" aria-hidden />}</span>
                          <span className="block text-[13px] text-pretty text-fg-muted">{t(`modesHint.${m}`)}{inPlan && laterPhase && `. ${tc("comingPhase")}`}</span>
                        </span>
                      </button>
                      {!inPlan && (canBilling
                        ? <Link href="/app/billing" className="mb-2.5 ml-10 mr-3.5 inline-block text-[13px] font-semibold text-link hover:underline">{tc("unavailablePlan")} · {tc("changePlan")}</Link>
                        : <span className="mb-2.5 ml-10 mr-3.5 block text-xs text-fg-muted">{tc("unavailablePlan")}</span>)}
                    </div>
                  );
                })}
              </Section>

              {numbers.length > 0 && (
                <Section title={t("schedule")} about={t("scheduleAbout")}>
                  <ul className="col-span-full rounded-[var(--radius-card)] border border-line">
                    {numbers.map((n) => <NumberRow key={n.id} n={n} />)}
                  </ul>
                </Section>
              )}

              <Section title={t("handoff")} about={t("handoffAbout")}>
                <p className="col-span-full rounded-[var(--radius-card)] bg-subtle px-3.5 py-2.5 text-[13px] text-pretty text-fg-secondary">{t("mandatoryRules")}</p>
                <Field label={t("handoffRules")} className="col-span-full"><Textarea rows={2} value={s.handoffRules} onChange={(e) => set("handoffRules", e.target.value)} /></Field>
                <Field label={t("handoffQueue")} className="col-span-full">
                  <div role="group" aria-label={t("handoffQueue")} className="flex flex-wrap gap-1.5">
                    {members.map((m) => {
                      const on = s.handoffQueue.includes(m.userId);
                      return <button key={m.userId} type="button" aria-pressed={on} onClick={() => set("handoffQueue", on ? s.handoffQueue.filter((x) => x !== m.userId) : [...s.handoffQueue, m.userId])}
                        className={cn("h-[30px] rounded-full border px-3 text-[13px] disabled:cursor-not-allowed max-lg:h-9", on ? "border-transparent bg-info-bg font-semibold text-info" : "border-line text-fg-secondary enabled:hover:bg-hover")}>{on && `${s.handoffQueue.indexOf(m.userId) + 1}. `}{m.name}</button>;
                    })}
                  </div>
                </Field>
                <Field label={t("handoffTimeout")}><Input type="number" min={10} max={60} value={s.handoffTimeoutS} onChange={(e) => set("handoffTimeoutS", Number(e.target.value))} /></Field>
                <Field label={t("noAnswerPhrase")} className="col-span-full"><Textarea rows={2} value={s.noAnswerPhrase} onChange={(e) => set("noAnswerPhrase", e.target.value)} /></Field>
              </Section>

              <Section title={t("limits")} about={t("limitsAbout")}>
                <Field label={t("maxCall")}><Input type="number" min={2} max={60} value={s.maxCallMinutes} onChange={(e) => set("maxCallMinutes", Number(e.target.value))} /></Field>
                <Field label={t("onLimit")}>
                  <Select value={s.onLimit} onChange={(e) => set("onLimit", e.target.value as AssistantSettings["onLimit"])}>
                    <option value="leads_only">{t("onLimitOpts.leads_only")}</option><option value="all_human">{t("onLimitOpts.all_human")}</option>
                  </Select>
                </Field>
              </Section>
            </fieldset>
            {canEdit && <SaveBar dirty={changes > 0} saving={pending} note={t("unsaved", { count: changes })} blocked={disclosureOk ? undefined : t("requiredDisclosure")} onSave={save} onCancel={() => setS(saved)} />}
          </div>
        </div>

        <aside aria-label={t("testAi")} className="flex min-w-0 flex-col border-line max-lg:order-first max-lg:shrink-0 max-lg:border-b lg:min-h-0 lg:border-l">
          <button type="button" aria-expanded={testOpen} aria-controls={testId} onClick={() => setTestOpen((o) => !o)} className="flex min-h-12 shrink-0 items-center gap-2.5 px-4 text-left text-sm font-semibold hover:bg-hover lg:hidden">
            <PhoneCall className="size-4 text-fg-muted" aria-hidden />{t("testAi")}
            {live && <Pill tone="ai" className="h-5">{tw("state.active")}</Pill>}
            <ChevronDown className={cn("ml-auto size-4 text-fg-muted transition-transform", testOpen && "rotate-180")} aria-hidden />
          </button>
          <div id={testId} className={cn("flex min-h-0 flex-1 flex-col", testOpen ? "max-lg:max-h-[58dvh]" : "max-lg:hidden")}>
            {workerCall && (
              <div role="group" aria-label={tw("modes")} className="mx-4 mt-3 flex shrink-0 gap-0.5 rounded-full bg-active p-0.5 max-lg:mt-0">
                {(["browser", "worker"] as const).map((mode) => (
                  <button key={mode} type="button" aria-pressed={testMode === mode} onClick={() => setTestMode(mode)}
                    className={cn("h-[26px] flex-1 rounded-full px-2.5 text-[13px] transition-colors max-lg:h-9", testMode === mode ? "bg-segment font-semibold" : "font-medium text-fg-secondary hover:text-fg")}>{tw(`mode.${mode}`)}</button>
                ))}
              </div>
            )}
            {testMode === "worker" && workerCall ? <WorkerCall {...workerCall} onLive={setLive} /> : <TestCall greeting={s.greeting} autoStart={autoTest} voiceRate={s.speed} engine={engine} onLive={setLive} />}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Словарь произношения: пары «слово — как сказать». Подписи над колонками, чтобы заполненная строка не теряла смысл */
function Dictionary({ words, onChange }: { words: AssistantSettings["pronunciation"]; onChange: (v: AssistantSettings["pronunciation"]) => void }) {
  const t = useTranslations("assistant");
  const tc = useTranslations("common");
  const put = (i: number, p: Partial<AssistantSettings["pronunciation"][number]>) => onChange(words.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const row = "grid grid-cols-[1fr_1fr_30px] items-center gap-2";
  return (
    <div role="group" aria-label={t("pronunciation")} className="col-span-full flex flex-col gap-1.5">
      <p className="text-xs text-fg-muted">{t("pronunciation")}</p>
      {words.length > 0 && <div aria-hidden className={cn(row, "-mb-0.5 text-xs text-fg-faint")}><span>{t("word")}</span><span>{t("say")}</span></div>}
      {words.map((p, i) => (
        <div key={i} className={row}>
          <Input value={p.word} aria-label={t("word")} onChange={(e) => put(i, { word: e.target.value })} />
          <Input value={p.say} aria-label={t("say")} onChange={(e) => put(i, { say: e.target.value })} />
          <button type="button" aria-label={`${tc("delete")}: ${p.word}`} onClick={() => onChange(words.filter((_, j) => j !== i))} className="inline-flex size-[30px] items-center justify-center rounded-full text-fg-muted enabled:hover:bg-hover enabled:hover:text-fg"><X className="size-4" /></button>
        </div>
      ))}
      <Button size="sm" variant="ghost" icon={<Plus />} className="-ml-2 w-fit px-2" onClick={() => onChange([...words, { word: "", say: "" }])}>{tc("add")}</Button>
    </div>
  );
}

/** Кто отвечает на номере. Сохраняется сразу, поэтому не ждёт общей кнопки */
function NumberRow({ n }: { n: PhoneNumber }) {
  const t = useTranslations("assistant");
  const te = useTranslations("enums");
  const [receive, setReceive] = React.useState(n.receive);
  const [sec, setSec] = React.useState(n.noAnswerSeconds ?? 15);
  const save = async (p: Parameters<typeof updateNumber>[1]) => { const r = await updateNumber(n.id, p); if (!r.ok) toast.error(r.error); else toast(t("saved")); };
  return (
    <li className="flex min-h-[50px] flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-3.5 py-2 last:border-b-0">
      <span className="w-[136px] shrink-0 font-mono text-[13px]">{formatPhone(n.e164)}</span>
      <Select value={receive} aria-label={`${t("schedule")}: ${formatPhone(n.e164)}`} className="w-auto min-w-[200px] flex-1" onChange={(e) => { const v = e.target.value as PhoneNumber["receive"]; setReceive(v); void save({ receive: v }); }}>
        {(["always", "no_answer", "schedule"] as const).map((r) => <option key={r} value={r}>{te(`receive.${r}`)}</option>)}
      </Select>
      {receive === "no_answer" && (
        <span className="flex items-center gap-1.5 text-xs text-fg-muted">
          <Input type="number" min={5} max={60} value={sec} aria-label={t("noAnswerAfter", { s: sec })} onChange={(e) => setSec(Number(e.target.value))} onBlur={() => save({ noAnswerSeconds: sec })} className="w-16" />{t("sec")}
        </span>
      )}
    </li>
  );
}

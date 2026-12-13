"use client";

import { useEffect, useState, useTransition, type FormEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Input, Select, cn } from "@all/ui";
import { FormField } from "@/components/organization/organization-fields";
import { saveWizard, submitWizard } from "@/lib/business-onboarding-actions";
import type { AssistantRevision, Hours, WizardPatch, WizardState } from "@/lib/business-onboarding-types";

const SPHERES = { autoservice: "Автосервис", salon: "Салон", clinic: "Клиника", dental: "Стоматология", service: "Сервис", polyclinic: "Поликлиника", other: "Другая сфера" };
const LANGUAGES = { ru:"Русский", ky:"Кыргызский", en:"Английский" };
const MODES = { leads:"Сбор заявок", consultation:"Консультация", booking:"Запись клиентов", semi:"Полуавтоматический", human:"Передача человеку", off:"Выключен" };
const DAYS = ["mon","tue","wed","thu","fri","sat","sun"];
const DAY_NAMES = ["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"];
const CHANNELS = {widget:"Виджет", telegram:"Telegram", whatsapp:"WhatsApp", instagram:"Instagram", email:"Email"};
const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const many = (data: FormData, key: string) => data.getAll(key).map(String);
const entry = (obj: Record<string,string>) => Object.entries(obj).map(([id,label]) => <option key={id} value={id}>{label}</option>);
const textareaClass = "w-full rounded-lg border border-line bg-bg p-2 text-sm";
function parseHours(form: FormData, prefix: string): Hours {
  const hours: Hours = {};
  for (const [index,day] of DAYS.entries()) {
    const raw = text(form, prefix + day);
    if (!raw) continue;
    hours[day] = raw.split(",").map((span) => {
      const match = /^([0-9]{2}:[0-9]{2})\s*-\s*([0-9]{2}:[0-9]{2})$/.exec(span.trim());
      if (!match || match[1]! >= match[2]!) throw new Error(`${DAY_NAMES[index]}: используйте интервалы 09:00-18:00.`);
      return { start: match[1]!, end: match[2]! };
    });
  }
  return hours;
}
function HoursEditor({ hours, prefix }: { hours: Hours; prefix: string }) {
  return <div className="grid gap-3 sm:grid-cols-2">{DAYS.map((day,index) => (
    <FormField label={DAY_NAMES[index]!} key={day}>{id => <Input id={id} name={prefix+day} placeholder="09:00-18:00" maxLength={100}
      defaultValue={hours?.[day]?.map(x => `${x.start}-${x.end}`).join(", ") ?? ""} />}</FormField>
  ))}</div>;
}
function Area({ name, label, value, max = 1000 }: { name:string; label:string; value?:string; max?:number }) {
  return <FormField label={label}>{id => <textarea id={id} name={name} maxLength={max} rows={2} defaultValue={value ?? ""} className={textareaClass} />}</FormField>;
}
function DomainLink({ href, children, onLeave }: { href:string; children:ReactNode; onLeave:(event:MouseEvent<HTMLAnchorElement>, href:string)=>void }) {
  return <Link href={href} onClick={e=>onLeave(e,href)} className="w-fit rounded-lg border border-line px-3 py-2 text-sm underline">{children}</Link>;
}

export function BusinessWizard({ step, initial, history }: { step:number; initial:WizardState; history:AssistantRevision[] }) {
  const router = useRouter();
  const [wizard,setWizard] = useState(initial);
  const [pending,start] = useTransition();
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [topics,setTopics] = useState(initial.assistant?.configuration.stopTopics?.join("\n") ?? "");
  useEffect(() => { setWizard(initial); }, [initial]);
  const company = wizard.company;
  const assistant = wizard.assistant?.configuration;
  const selected = wizard.steps[step-1]!;
  const ready = wizard.steps.slice(0,10).every(row => row.complete);
  const reviewing = wizard.moderator?.status === "queued";
  const done = company.status === "active";
  function apply(next: number, data?: WizardPatch) {
    if (pending) return;
    start(async () => {
      setError(""); setNotice("");
      const out = await saveWizard(wizard.companyId, data ?? { step:next, revision:wizard.revision });
      if (!out.ok) { setError(out.error); return; }
      setWizard(out.state);
      if (next !== step) router.push(`/onboarding/${next}`);
      else { setNotice("Черновик сохранён."); if (step === 9) router.refresh(); }
    });
  }
  function leave(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (pending) return;
    if (wizard.currentStep === step) { router.push(href); return; }
    start(async () => {
      const out = await saveWizard(wizard.companyId, { step, revision:wizard.revision });
      if (!out.ok) { setError(out.error); return; }
      router.push(href);
    });
  }
  function collect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const clicked = (event.nativeEvent as SubmitEvent).submitter;
    const next = clicked?.getAttribute("data-continue") ? Math.min(12,step+1) : step;
    const payload: WizardPatch = { step:next, revision:wizard.revision };
    try {
      if (step === 1) payload.company = { name:text(form,"name"), country:text(form,"country"), timezone:text(form,"timezone"),
        currency:text(form,"currency"), contactEmail:text(form,"contactEmail"), contactPhone:text(form,"contactPhone") };
      if (step === 2) payload.company = { sphere:text(form,"sphere") };
      if (step === 7) payload.company = { hours:parseHours(form,"company-") };
      if (step === 9) payload.assistant = {
        name:text(form,"name"), primaryLanguage:text(form,"primaryLanguage"), additionalLanguages:many(form,"additionalLanguages"),
        voice:text(form,"voice"), tone:text(form,"tone"), greeting:text(form,"greeting"), answerStyle:text(form,"answerStyle"),
        rules:text(form,"rules"), hours:parseHours(form,"assistant-"), stopTopics:topics.split("\n").map(x=>x.trim()).filter(Boolean),
        complaintRules:text(form,"complaintRules"), handoffRules:text(form,"handoffRules"), endingRules:text(form,"endingRules"), mode:text(form,"mode"),
      };
      if (step === 10) payload.connectionPlan = { telephony:text(form,"telephony"), channels:many(form,"channels") };
      apply(next,payload);
    } catch (err) { setError(err instanceof Error ? err.message : "Не удалось проверить данные."); }
  }
  const editor = step === 1 || step === 2 || step === 7 || step === 9 || step === 10;
  return <div className="mx-auto grid min-h-dvh max-w-6xl gap-5 p-4 md:grid-cols-[250px_1fr] md:p-6">
    <aside className="space-y-3">
      <h1 className="font-display text-xl">Настройка компании</h1>
      <p className="text-sm text-fg-muted">{company.name}</p>
      <label htmlFor="onboarding-progress" className="text-sm">Готовность: {wizard.progress}%</label>
      <progress id="onboarding-progress" value={wizard.progress} max={100} className="block w-full" />
      <nav aria-label="Шаги мастера"><ol className="space-y-1">{wizard.steps.map(row => (
        <li key={row.step}><button type="button" disabled={pending} aria-current={row.step===step ? "step" : undefined}
          onClick={() => { if (row.step !== step) apply(row.step); }}
          className={cn("flex w-full gap-2 rounded-md p-2 text-left text-sm hover:bg-hover",row.step===step && "bg-active font-semibold")}>
          <span aria-hidden="true">{row.complete ? "✓" : row.step}</span><span>{row.title}</span></button></li>
      ))}</ol></nav>
      <Link href="/app" onClick={e=>leave(e,"/app")} className="text-sm underline">Выйти из мастера</Link>
    </aside>
    <main className="min-w-0 space-y-4 rounded-xl border border-line p-5">
      <header><p className="text-xs uppercase text-fg-muted">Шаг {step} из 12</p><h2 className="font-display text-2xl">{selected.title}</h2></header>
      {step <= 10 && selected.missing.length>0 && <section aria-label="Недостающие данные" className="rounded-lg border border-line p-3 text-sm">
        <h3 className="font-semibold">Что ещё нужно</h3><ul className="list-disc pl-5">{selected.missing.map(m => <li key={m.key}>{m.label}</li>)}</ul>
      </section>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {editor ? <form onSubmit={collect} className="space-y-4">
        {step===1 && <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Название компании">{id=><Input id={id} name="name" required maxLength={160} defaultValue={company.name}/>}</FormField>
          <FormField label="Страна (код ISO)">{id=><Input id={id} name="country" maxLength={2} pattern="[A-Za-z]{2}" placeholder="KG" defaultValue={company.country}/>}</FormField>
          <FormField label="Часовой пояс">{id=><Input id={id} name="timezone" required maxLength={64} defaultValue={company.timezone}/>}</FormField>
          <FormField label="Валюта">{id=><Select id={id} name="currency" defaultValue={company.currency}>{entry({KGS:"KGS",KZT:"KZT",RUB:"RUB",USD:"USD"})}</Select>}</FormField>
          <FormField label="Рабочий email">{id=><Input id={id} name="contactEmail" type="email" defaultValue={company.contactEmail}/>}</FormField>
          <FormField label="Рабочий телефон">{id=><Input id={id} name="contactPhone" type="tel" defaultValue={company.contactPhone}/>}</FormField>
        </div>}
        {step===2 && <>
          <FormField label="Сфера деятельности">{id=><Select id={id} name="sphere" defaultValue={company.sphere}>{entry(SPHERES)}</Select>}</FormField>
          <div className="rounded-lg border border-line p-3 text-sm"><p className="font-medium">Шаблон: {SPHERES[company.sphere as keyof typeof SPHERES] ?? "Другая сфера"}</p>
            <p>{wizard.template.hints.join(" ")}</p><ul className="list-disc pl-5">{wizard.template.sections.map(x=><li key={x}>{x}</li>)}</ul></div>
        </>}
        {step===7 && <><p className="text-sm">Интервалы указываются по местному времени ({company.timezone}). Выходные оставьте пустыми.</p><HoursEditor hours={company.hours} prefix="company-" /><DomainLink onLeave={leave} href="/app/settings/branches">Графики филиалов</DomainLink></>}
        {step===9 && <>
          <p role="status" className="rounded-lg border border-line p-2 text-sm">AI не подключён. Эти настройки не включают ответы, звонки или оплату.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Имя ассистента">{id=><Input id={id} name="name" required maxLength={120} defaultValue={assistant?.name}/>}</FormField>
            <FormField label="Режим работы">{id=><Select id={id} name="mode" defaultValue={assistant?.mode ?? "off"}>{entry(MODES)}</Select>}</FormField>
            <FormField label="Основной язык">{id=><Select id={id} name="primaryLanguage" defaultValue={assistant?.primaryLanguage ?? "ru"}>{entry(LANGUAGES)}</Select>}</FormField>
            <FormField label="Голос">{id=><Select id={id} name="voice" defaultValue={assistant?.voice ?? "unset"}>{entry({unset:"Не настроен",neutral:"Нейтральный",warm:"Тёплый",low:"Низкий",bright:"Звонкий"})}</Select>}</FormField>
            <FormField label="Тон общения">{id=><Select id={id} name="tone" defaultValue={assistant?.tone ?? "neutral"}>{entry({formal:"Формальный",friendly:"Дружелюбный",neutral:"Нейтральный"})}</Select>}</FormField>
            <fieldset className="space-x-3 text-sm"><legend>Дополнительные языки</legend>{Object.entries(LANGUAGES).map(([code,label])=><label key={code}><input type="checkbox" name="additionalLanguages" value={code} defaultChecked={assistant?.additionalLanguages?.includes(code)}/> {label}</label>)}</fieldset>
          </div>
          <Area name="greeting" label="Приветствие" value={assistant?.greeting} />
          <Area name="answerStyle" label="Стиль ответов" value={assistant?.answerStyle} />
          <Area name="rules" label="Правила поведения" max={2000} value={assistant?.rules} />
          <FormField label="Запрещённые темы (по одной на строку)">{id=><textarea id={id} className={textareaClass} value={topics} onChange={e=>setTopics(e.target.value)} rows={3} maxLength={3200}/>}</FormField>
          <Button type="button" variant="secondary" onClick={()=>setTopics(previous=>Array.from(new Set([...previous.split("\n").filter(Boolean),...wizard.template.stopTopics])).join("\n"))}>Подставить темы из отраслевого шаблона</Button>
          <Area name="complaintRules" label="Обработка жалоб" value={assistant?.complaintRules} />
          <Area name="handoffRules" label="Передача человеку" value={assistant?.handoffRules} />
          <Area name="endingRules" label="Завершение диалога" value={assistant?.endingRules} />
          <h3 className="font-semibold">График ассистента</h3><HoursEditor hours={assistant?.hours ?? {}} prefix="assistant-" />
          <details><summary>История конфигурации (до 50 последних версий)</summary>
            {history.map(v=><details key={v.version} className="my-2 rounded border border-line p-2"><summary>Версия {v.version}: {v.configuration.name}</summary>
              <p>{new Date(v.createdAt).toLocaleString("ru")}</p><p>{MODES[v.configuration.mode as keyof typeof MODES]} · {v.configuration.greeting || "Без приветствия"}</p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(v.configuration,null,2)}</pre></details>)}
          </details>
        </>}
        {step===10 && <>
          <p className="text-sm">Здесь сохраняется только план. Он не подключает телефонию, не отправляет сообщения и не списывает деньги.</p>
          <FormField label="Телефония">{id=><Select id={id} name="telephony" defaultValue={wizard.connectionPlan.telephony??"later"}>{entry({later:"Подключить позже",forwarding:"Переадресация своего номера",platform_number:"Номер платформы",sip:"SIP к АТС"})}</Select>}</FormField>
          <fieldset className="space-x-3 text-sm"><legend>Планируемые каналы</legend>{Object.entries(CHANNELS).map(([code,label])=><label key={code}><input type="checkbox" name="channels" value={code} defaultChecked={wizard.connectionPlan.channels?.includes(code)}/> {label}</label>)}</fieldset>
          <DomainLink onLeave={leave} href="/app/integrations">Отдельные настройки подключений</DomainLink>
        </>}
        <div className="flex flex-wrap gap-2"><Button type="submit" variant="secondary" loading={pending}>Сохранить черновик</Button>
          <Button type="submit" variant="primary" data-continue="1" loading={pending}>Сохранить и продолжить</Button></div>
      </form> : <section className="grid gap-3 text-sm">
        {step===3 && <><p>Действующих филиалов: {wizard.counts.branches}</p><DomainLink onLeave={leave} href="/app/settings/branches">Настроить филиалы</DomainLink></>}
        {step===4 && <><p>{wizard.template.hints.join(" ")}</p><DomainLink onLeave={leave} href="/app/knowledge">Открыть анкету компании</DomainLink></>}
        {step===5 && <><p>Действующих услуг: {wizard.counts.services}</p><DomainLink onLeave={leave} href="/app/knowledge/services">Добавить услуги и цены</DomainLink></>}
        {step===6 && <><p>Сотрудников или карточек специалистов: {wizard.counts.staff}</p><DomainLink onLeave={leave} href="/app/team">Пригласить сотрудника</DomainLink><DomainLink onLeave={leave} href="/app/knowledge/staff">Карточки специалистов</DomainLink></>}
        {step===8 && <><p>Опубликованная версия: {wizard.counts.knowledgeVersion ?? "ещё нет"}</p><DomainLink onLeave={leave} href="/app/knowledge">Проверить и опубликовать данные</DomainLink><DomainLink onLeave={leave} href="/app/knowledge/library">Материалы базы знаний</DomainLink></>}
        {(step===11 || step===12) && !ready && <section><h3 className="font-semibold">Причины, по которым заявка пока недоступна</h3>
          <ul className="list-disc space-y-2 pl-5">{wizard.steps.slice(0,10).filter(x=>!x.complete).map(row=><li key={row.step}><button type="button" className="text-left underline" disabled={pending} onClick={()=>apply(row.step)}>{row.title}</button>: {row.missing.map(x=>x.label).join("; ")}</li>)}</ul></section>}
        {step===11 && ready && <p>Обязательные данные заполнены.</p>}
        {step===12 && <>
          <p>Отправка не требует оплаты, подключения AI или телефонии.</p>
          <a className="underline" href="/app/moderation">Решения модератора и повторная отправка</a>
          {reviewing ? <p role="status" className="font-medium">Отправлено на ручную модерацию.</p> : done ? <p>Компания активирована.</p> :
            <Button variant="primary" disabled={!ready} loading={pending} onClick={()=>start(async ()=>{
              setError(""); const result=await submitWizard(wizard.companyId,wizard.revision);
              if (result.ok) setWizard(result.state); else setError(result.error);
            })}>Отправить на модерацию</Button>}
          {wizard.moderator?.reason && <p>Комментарий модератора: {wizard.moderator.reason}</p>}
        </>}
        {step<12 && <Button variant="primary" className="w-fit" loading={pending} onClick={()=>apply(step+1)}>Далее</Button>}
      </section>}
      <footer className="flex flex-wrap gap-3 border-t border-line pt-3">
        {step>1 && <Button variant="secondary" loading={pending} onClick={()=>apply(step-1)}>Назад</Button>}
        <Button variant="secondary" loading={pending} onClick={()=>router.refresh()}>Обновить проверку</Button>
      </footer>
    </main>
  </div>;
}

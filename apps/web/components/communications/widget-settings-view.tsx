"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Button, Input, PageHeader, Textarea } from "@all/ui";
import { saveWidgetSettings, setWidgetAvailability, type WidgetAdminData } from "@/lib/widget-owner-actions";
import { caption, FormField, grid, Notice, panel } from "@/components/organization/organization-fields";

const noSubscription = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => "";

function text(data: FormData, key: string) { return String(data.get(key) ?? "").trim(); }

export function WidgetSettingsView({ company, widget, owner }: { company: string; widget: WidgetAdminData; owner: boolean }) {
  const [installation, setInstallation] = useState(widget);
  const currentOrigin = useSyncExternalStore(noSubscription, browserOrigin, serverOrigin);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, start] = useTransition();
  const snippet = installation.id && currentOrigin ? `<script async src="${currentOrigin}/all-widget/v1/loader.js" data-widget="${installation.id}"></script>` : "";
  return <div className="flex min-h-0 flex-1 flex-col">
    <PageHeader title="Чат-виджет компании"><Link href="/app/inbox" className="text-xs underline">Открыть Inbox</Link></PageHeader>
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <section className={`${panel} space-y-3`}>
          <h2 className="font-display text-lg">Доступность оператора</h2>
          <p className={caption}>{!installation.enabled ? "Виджет пока выключен." : installation.available ? "Оператор отметил, что сейчас отвечает." : "Оператор не отметил присутствие. Сообщения поступают в очередь."}</p>
          <p className={caption}>Метка доступности действует 20 минут, затем автоматически исчезает. Она не обещает время ответа.</p>
          {installation.enabled && <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy} onClick={() => start(async () => {
              setError(""); setStatus(""); const r = await setWidgetAvailability(company,true);
              if (!r.ok) setError(r.error); else { setInstallation(r.data); setStatus("Доступность включена на 20 минут."); }
            })}>Отметить доступность на 20 минут</Button>
            <Button type="button" disabled={busy} onClick={() => start(async () => {
              setError(""); setStatus(""); const r = await setWidgetAvailability(company,false);
              if (!r.ok) setError(r.error); else { setInstallation(r.data); setStatus("Оператор отмечен как недоступный."); }
            })}>Снять отметку доступности</Button>
          </div>}
        </section>
        {owner && <form className={`${panel} space-y-3`} onSubmit={(event) => {
          event.preventDefault(); const d=new FormData(event.currentTarget);
          setError(""); setStatus("");
          start(async () => {
            const r = await saveWidgetSettings(company, {
              enabled:d.has("enabled"),origins:text(d,"origins").split(/[\n,]+/).map((s)=>s.trim()).filter(Boolean),
              name:text(d,"name"),greeting:text(d,"greeting"),primaryColor:text(d,"primaryColor"),
              showLogo:d.has("showLogo"),privacyUrl:text(d,"privacyUrl"),fallbackText:text(d,"fallbackText"),
            });
            if (!r.ok) { setError(r.error); return; }
            setInstallation(r.data); setStatus("Настройки виджета сохранены.");
          });
        }}>
          <h2 className="font-display text-lg">Установка и оформление</h2>
          <fieldset className={grid} disabled={busy}>
            <FormField label="Название виджета">{(id) => <Input id={id} name="name" defaultValue={installation.name} maxLength={80} required />}</FormField>
            <FormField label="Цвет виджета">{(id) => <Input id={id} type="color" name="primaryColor" defaultValue={installation.primaryColor} />}</FormField>
            <FormField label="Приветствие">{(id) => <Textarea id={id} name="greeting" defaultValue={installation.greeting} maxLength={350} required />}</FormField>
            <FormField label="Текст, когда оператор недоступен">{(id) => <Textarea id={id} name="fallbackText" defaultValue={installation.fallbackText} maxLength={300} />}</FormField>
            <FormField label="Политика конфиденциальности (HTTPS)">{(id) => <Input id={id} type="url" name="privacyUrl" defaultValue={installation.privacyUrl} maxLength={360} />}</FormField>
            <FormField label="Разрешённые origin (по одному на строку)">{(id) => <Textarea id={id} name="origins" placeholder="https://www.example.com" defaultValue={installation.origins.join("\n")} maxLength={3200} />}</FormField>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="showLogo" defaultChecked={installation.showLogo} /> Показать логотип компании</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={installation.enabled} /> Включить виджет на разрешённых сайтах</label>
          </fieldset>
          <p className={caption}>Вводите точный HTTPS-origin без пути. Для тестов разрешён HTTP только на localhost. После удаления origin гостевые сеансы с него отзываются.</p>
          <p className={caption}>Логотип берётся из <Link href="/app/settings/company" className="underline">реквизитов компании</Link>. Ставьте виджет только на сайт, которому доверяете.</p>
          <Button type="submit" variant="primary" loading={busy}>Сохранить настройки виджета</Button>
        </form>}
        {owner && snippet && <section className={`${panel} space-y-3`}>
          <h2 className="font-display text-lg">Код подключения</h2>
          <p className={caption}>Вставьте строку на сайт перед закрывающим тегом body. Код публичный и не содержит паролей или токенов.</p>
          <FormField label="Код виджета">{(id) => <Textarea id={id} readOnly value={snippet} onFocus={(e)=>e.currentTarget.select()} />}</FormField>
          <Button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(snippet); setStatus("Код скопирован."); }
            catch { setError("Скопируйте код из поля вручную."); }
          }}>Скопировать код</Button>
        </section>}
        <Notice error={error} status={status} />
      </div>
    </div>
  </div>;
}

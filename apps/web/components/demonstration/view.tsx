import { useFormatter } from "next-intl";
import type { DemoSession, Template } from "./contract";
import { box } from "./contract";
import { useDemoText } from "./localized";

export function TemplateView({ template }: { template: Template }) {
  const { t, sample } = useDemoText();
  const format = useFormatter();
  return <section aria-label={t("company")} className={box}>
    <header>
      <h2 className="break-words text-xl font-semibold">{sample(template.companyName)}</h2>
      <p className="break-words">{sample(template.description)}</p>
      <p className="text-sm">{t("version", { version: template.version })}</p>
    </header>
    <dl className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div><dt className="font-semibold">{t("services")}</dt><dd>{template.services.map(({ name }) => sample(name)).join(", ") || t("noData")}</dd></div>
      <div><dt className="font-semibold">{t("staff")}</dt><dd>{template.staff.map(({ name }) => sample(name)).join(", ") || t("noData")}</dd></div>
      <div><dt className="font-semibold">{t("prices")}</dt><dd>
        {template.prices.length ? <ul className="list-inside list-disc">{template.prices.map((item, i) =>
          <li key={i}>{sample(item.name)}: {format.number(Number(item.amount), { style: "currency", currency: item.currency, currencyDisplay: "code", maximumFractionDigits: 0 })}</li>)}</ul> : t("noData")}
      </dd></div>
      <div><dt className="font-semibold">{t("schedule")}</dt><dd className="whitespace-pre-wrap">{sample(template.schedule) || t("noData")}</dd></div>
      <div><dt className="font-semibold">{t("rules")}</dt><dd className="whitespace-pre-wrap">{sample(template.bookingRules) || t("noData")}</dd></div>
      <div><dt className="font-semibold">{t("settings")}</dt><dd>{sample(template.assistantSettings.greeting) || t("noGreeting")} · {sample(template.assistantSettings.tone) || t("noTone")}</dd></div>
    </dl>
    <div><h3 className="font-semibold">{t("faq")}</h3>
      {template.faq.length ? <dl className="space-y-2">{template.faq.map(({ question, answer }, i) => <div key={i}><dt>{sample(question)}</dt><dd>{sample(answer)}</dd></div>)}</dl> : <p>{t("emptyFaq")}</p>}
    </div>
  </section>;
}

export function DemoSummary({ session }: { session: DemoSession }) {
  const { t, sample, roleName } = useDemoText();
  const format = useFormatter();
  // A role switch never moves an existing lead or booking to another role.
  const originalRole = (role?: string) => role && role !== session.role ? " · " + roleName(role) : "";
  return <section aria-label={t("summary")} className={box} data-testid="demo-summary">
    <h2 className="text-xl font-semibold">{t("summary")}</h2>
    <p>{t("currentRole", { name: roleName(session.role) })}</p>
    <p data-testid="demo-lead">{t("lead", { status: t(session.lead ? "created" : "notCreated") })}{originalRole(session.lead?.role)}</p>
    <p data-testid="demo-booking">{t("booking", { status: session.booking ? sample(session.booking.label) : t("notCreated") })}{originalRole(session.booking?.role)}</p>
    <p>{t("disclaimer")}</p>
    <h3 className="font-semibold">{t("historyTitle")}</h3>
    {session.history.length ? <ol className="list-inside list-decimal space-y-2 break-words">{session.history.map((event, i) =>
      <li key={i}><time dateTime={event.at}>{format.dateTime(new Date(event.at), { dateStyle: "short", timeStyle: "short" })}</time> · {t("notice." + event.action)}</li>)}</ol> : <p>{t("noEvents")}</p>}
  </section>;
}

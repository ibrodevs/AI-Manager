"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight, CircleCheck, CircleDashed } from "lucide-react";
import { Button, EmptyState, Kpi, KpiStrip, Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger, PageHeader, Panel, Pill, TimeText, buttonClass, cn, toast } from "@all/ui";
import type { OverviewData } from "@/lib/data/repo";
import type { PhoneNumber } from "@/lib/data/types";
import { updateLead, markCallback } from "@/lib/actions";
import { useNow } from "@/lib/use-now";
import { useRealtime } from "@/lib/use-realtime";
import { fmtInt, formatPhone, formatTime, leadEventStatus } from "@/lib/format";
import { useFormat } from "@/lib/use-format";
import { LeadStatusPill, STATUSES } from "../leads/lead-status";

type Data = OverviewData;
type Attention = Data["attention"][number];

/** Что делать сейчас, в порядке срочности: люди ждут → жалобы → AI не знает ответа → сломалось подключение */
const GROUPS = [
  { key: "waiting", kinds: ["urgent", "sla", "missed"] },
  { key: "complaints", kinds: ["complaint"] },
  { key: "unanswered", kinds: ["unanswered"] },
  { key: "integrations", kinds: ["integration"] },
] as const satisfies readonly { key: string; kinds: readonly Attention["kind"][] }[];

export function Overview({ data, members, numbers, me, mvp = false, canEdit = true, canKb = true, canBilling = true }: {
  data: Data; members: { userId: string; name: string }[]; me: string; mvp?: boolean; canEdit?: boolean; canKb?: boolean; canBilling?: boolean;
  /** Кто берёт трубку на каждом номере: видят собственник и админ */
  numbers?: (Pick<PhoneNumber, "id" | "e164" | "receive" | "noAnswerSeconds" | "connectionStatus"> & { branch?: string })[];
}) {
  const t = useTranslations("overview");
  const tm = useTranslations("mvp");
  const te = useTranslations("enums");
  const tl = useTranslations("leads");
  const { formatDay, relativeTime } = useFormat();
  const router = useRouter();
  const [done, setDone] = React.useState<Set<string>>(new Set());
  const now = useNow();
  const k = data.kpi;

  // KPI и лента обновляются без перезагрузки
  useRealtime((e) => { if (e.type === "call.created" || e.type === "lead.created" || e.type === "lead.updated") router.refresh(); });

  const resolve = (id: string) => setDone((s) => new Set(s).add(id));
  const delta = k.callsToday - k.callsYesterday;
  // Сотруднику анкета и подключения закрыты: строки, где он ничего не может сделать, не показываем
  const items = data.attention.filter((a) => !done.has(a.id) && (canKb || (a.kind !== "unanswered" && a.kind !== "integration")));
  const groups = GROUPS.map((g) => ({ key: g.key, items: items.filter((a) => (g.kinds as readonly string[]).includes(a.kind)) })).filter((g) => g.items.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} meta={<Now />} />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        <KpiStrip className={cn("grid-cols-3", canKb ? "xl:grid-cols-6" : "xl:grid-cols-5")}>
          <Kpi as={Link} label={t("kpiCalls")} value={k.callsToday} note={delta > 0 ? t("moreThanYesterday", { count: delta }) : t("yesterdayTotal", { count: k.callsYesterday })} tone={delta > 0 ? "good" : "neutral"} href="/app/calls?view=today" />
          <Kpi as={Link} label={t("kpiAnswered")} value={k.callsToday ? `${k.answeredPct}%` : "—"} note={k.callsToday ? t("answeredOf", { answered: k.callsToday - k.missed, total: k.callsToday }) : undefined} href="/app/calls?view=today" />
          <div className="contents max-md:hidden">
            <Kpi as={Link} label={t("kpiNewLeads")} value={k.newLeads} note={t("withoutOwner")} href="/app/leads?view=new" />
            <Kpi as={Link} label={t("kpiMissed")} value={k.missed} note={k.missedReason === "busy" ? t("linesBusy") : k.missedReason} href="/app/calls?view=missed" />
          </div>
          {mvp ? (
            <Kpi as={Link} label={tm("kpiProcessed")} value={data.leadStats.processed} note={`${tm("kpiLeadsTotal")}: ${data.leadStats.total}`} href="/app/leads" />
          ) : (
            <Kpi as={Link} label={t("kpiMinutesLeft")} value={k.minutesTotal ? fmtInt(k.minutesLeft) : "—"} note={k.minutesTotal ? t("minutesOf", { total: fmtInt(k.minutesTotal) }) : t("noPlan")} href={canBilling ? "/app/billing" : undefined} />
          )}
          {canKb && <div className="contents max-md:hidden"><Kpi as={Link} label={t("kpiKb")} value={`${k.kbIndex}%`} note={t("unansweredQuestions", { count: k.unanswered })} href="/app/knowledge" /></div>}
        </KpiStrip>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 max-lg:flex-none lg:grid-cols-[3fr_2fr]">
          <Panel title={<>{t("attention")} {items.length > 0 && <span className="pl-1 font-sans text-[13px] font-normal tracking-normal text-fg-muted">{items.length}</span>}</>} bodyClassName="overflow-auto pb-2">
            {items.length === 0 && !data.firstWeek && <EmptyState title={t("attentionEmpty")} />}
            {groups.map((g, gi) => (
              <section key={g.key}>
                <h3 className="flex items-baseline gap-1.5 px-4 pb-1 pt-3 text-xs font-semibold uppercase leading-[18px] tracking-[0.04em] text-fg-muted">
                  {t(`groups.${g.key}`)}<span className="font-mono text-[11px] font-normal normal-case tracking-normal tabular-nums text-fg-faint">{g.items.length}</span>
                </h3>
                <ul>
                  {g.items.map((a, i) => <AttentionRow key={a.id} a={a} waiting={g.key === "waiting"} main={gi === 0 && i === 0 && g.key === "waiting"} members={members} me={me} now={now} canEdit={canEdit} onDone={() => resolve(a.id)} />)}
                </ul>
              </section>
            ))}
            {data.firstWeek && <Launch steps={canKb} ruled={items.length > 0} done={{ act1: k.kbIndex >= 80, act4: members.length > 1, act5: !!numbers?.some((n) => n.connectionStatus === "verified") }} />}
          </Panel>

          <div className="flex min-h-0 flex-col gap-4 lg:overflow-y-auto">
            <HourChart today={data.hours.today} yesterday={data.hours.yesterday} />
            {mvp ? (
              <>
                <Panel className="shrink-0" title={tm("leadsByStatus")} aside={<Link href="/app/leads" className="text-[13px] font-semibold text-link">{tm("kpiLeadsTotal")}: <span className="tabular-nums">{data.leadStats.total}</span></Link>}>
                  <ul className="flex flex-col gap-2 px-4 pb-4 pt-1" data-testid="leads-by-status">
                    {STATUSES.map((st) => {
                      const v = data.leadStats.byStatus[st];
                      return (
                        <li key={st} className="grid grid-cols-[120px_1fr_40px] items-center gap-2 text-[13px]">
                          <LeadStatusPill status={st} className="w-fit" />
                          <span className="h-1.5 rounded-full bg-active"><span className="block h-1.5 rounded-full bg-accent" style={{ width: `${data.leadStats.total ? (v / data.leadStats.total) * 100 : 0}%` }} /></span>
                          <span className="text-right font-semibold tabular-nums">{v}</span>
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
                <Panel className="min-h-40 flex-1" title={tm("recentActions")} bodyClassName="overflow-auto pb-2">
                  {data.recent.length === 0 ? <EmptyState title={tm("recentEmpty")} /> : (
                    <ul data-testid="recent-actions">
                      {data.recent.map((e) => (
                        <li key={e.id} className="mx-4 flex min-h-10 items-center gap-2 border-t border-line text-[13px] first:border-t-0">
                          <span suppressHydrationWarning className="w-24 shrink-0 truncate whitespace-nowrap text-fg-muted">{relativeTime(e.createdAt)}</span>
                          <span className={cn("shrink-0 font-semibold", e.actorKind === "ai" && "text-ai")}>{e.actorKind === "ai" ? tl("ai") : e.actorKind === "system" ? tl("system") : members.find((m) => m.userId === e.actorId)?.name ?? "—"}</span>
                          <span className="shrink-0 text-fg-secondary">{tl(`events.${e.action}`)}{e.action === "status" && leadEventStatus(e.after) && te.has(`leadStatus.${leadEventStatus(e.after)}`) ? ` → ${te(`leadStatus.${leadEventStatus(e.after)}` as "leadStatus.new")}` : ""}</span>
                          <Link href={`/app/leads?open=${e.leadId}`} className="min-w-0 flex-1 truncate hover:underline"><span className="font-mono text-xs text-fg-muted">#{e.leadNumber}</span> {e.leadTitle}</Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </>
            ) : (
              <Panel className="shrink-0" title={t("status")} aside={canKb && <Link href="/app/assistant" className="text-[13px] font-semibold text-link hover:underline">{t("setup")}</Link>} bodyClassName="px-4 pb-2">
                <StatusRow label={t("lines")}>
                  {data.status.linesTotal === 0 ? <span className="font-normal text-fg-muted">{t("noLines")}</span> : <span className="inline-flex items-center gap-2.5">
                    <span aria-hidden className="inline-flex gap-1">{Array.from({ length: Math.min(8, data.status.linesTotal) }, (_, i) => <span key={i} className={cn("h-2 w-[22px] rounded-full", i < data.status.linesBusy ? "bg-ai-solid" : "bg-active")} />)}</span>
                    {t("linesValue", { busy: data.status.linesBusy, total: data.status.linesTotal })}
                  </span>}
                </StatusRow>
                {numbers ? numbers.map((n) => (
                  <StatusRow key={n.id} label={<>{n.branch && <>{n.branch} </>}<span className={cn("font-mono text-xs", n.branch && "pl-1 text-fg-muted")}>{formatPhone(n.e164)}</span></>}>
                    {n.connectionStatus && n.connectionStatus !== "verified" ? <span className="text-warning">{t("numberPending")}</span> : t(`receive.${n.receive}`, { seconds: n.noAnswerSeconds ?? 15 })}
                  </StatusRow>
                )) : data.status.numbers.length > 0 && <StatusRow label={t("numbers")}><span className="flex flex-col font-mono text-xs">{data.status.numbers.map((n) => <span key={n.id}>{formatPhone(n.e164)}</span>)}</span></StatusRow>}
                <StatusRow label={t("kpiKb")}>{data.status.lastPublish?.publishedAt ? t("publishedVersion", { version: data.status.lastPublish.version, date: formatDay(data.status.lastPublish.publishedAt) }) : "—"}</StatusRow>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const LAUNCH = [["act1", "/app/knowledge"], ["act2", "/app/assistant"], ["act3", "/app/integrations"], ["act4", "/app/team"], ["act5", "/app/settings/numbers"]] as const;

/** Первые дни: пока звонков мало, под живыми задачами лежит список запуска. Отмечаем то, что видно по данным. */
function Launch({ steps, ruled, done }: { steps: boolean; ruled: boolean; done: Partial<Record<(typeof LAUNCH)[number][0], boolean>> }) {
  const t = useTranslations("overview");
  return (
    <section className={cn("mx-4 pt-1.5", ruled && "mt-3 border-t border-line pt-4")}>
      {steps && <h3 className="font-display text-[15px] font-bold leading-5 tracking-[-0.02em]">{t("activation")}</h3>}
      <p className="pt-0.5 text-[13px] text-pretty text-fg-muted">{t("firstWeek")}</p>
      {steps && (
        <ul className="pt-1.5">
          {LAUNCH.map(([key, href]) => (
            <li key={key} className="border-t border-line first:border-t-0">
              <Link href={href} className="group flex min-h-10 items-center gap-2.5 py-1.5 text-sm">
                {done[key] ? <CircleCheck className="size-4 shrink-0 text-success" aria-hidden /> : <CircleDashed className="size-4 shrink-0 text-fg-muted" aria-hidden />}
                <span className={cn("min-w-0 flex-1", done[key] ? "text-fg-muted" : "font-medium group-hover:underline group-hover:underline-offset-[3px]")}>{t(key)}{done[key] && <span className="sr-only">, {t("done")}</span>}</span>
                <ChevronRight className="size-4 shrink-0 text-fg-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** «Четверг, 24 декабря, 14:20»: часы считает браузер, чтобы время на сервере и у человека не расходилось */
function Now() {
  const { formatWeekday } = useFormat();
  const [now, setNow] = React.useState<Date>();
  React.useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  if (!now) return null;
  return <>{formatWeekday(now)}, {formatTime(now.toISOString())}</>;
}

function StatusRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[42px] items-center justify-between gap-3 border-t border-line py-2.5 text-[13px] first:border-t-0">
      <span className="min-w-0">{label}</span><span className="text-right font-semibold tabular-nums">{children}</span>
    </div>
  );
}

/** Строка ленты: что случилось, у кого, сколько ждёт и одно действие, которое закрывает вопрос без перехода */
function AttentionRow({ a, now, waiting, main, members, me, canEdit, onDone }: { a: Attention; now: number; waiting: boolean; main: boolean; members: { userId: string; name: string }[]; me: string; canEdit: boolean; onDone: () => void }) {
  const t = useTranslations("overview");
  const { formatSpan } = useFormat();
  const [called, setCalled] = React.useState(false);
  // Одно чёрное действие на панель — у самого срочного. Остальные текстовые: иначе в колонке десяток одинаковых пилюль
  const act = (extra = "") => buttonClass({
    size: "sm",
    variant: main ? "primary" : "ghost",
    className: cn("w-28 justify-center max-md:h-11 max-md:w-auto max-md:px-5",
      !main && "border border-transparent font-medium text-fg-secondary hover:border-line-strong hover:bg-elevated hover:text-fg focus-visible:border-line-strong",
      extra),
  });
  const phone = (s: string) => (s.startsWith("+") ? formatPhone(s) : s);
  const title = a.kind === "missed" ? t("missedTitle") : a.kind === "integration" ? a.subtitle || a.title : a.title;
  const who = a.kind === "missed" ? phone(a.title) : a.kind === "integration" ? "" : a.kind === "unanswered" ? t("asked", { count: Number(a.subtitle) }) : phone(a.subtitle);
  // Сколько ждёт: у просроченных — с момента, когда вышел срок. Для вопросов к анкете время ничего не решает
  const span = a.kind === "unanswered" ? "" : formatSpan(now - new Date(a.at).getTime());
  const assign = async (userId: string, note: string) => {
    const r = await updateLead(a.leadId!, { assigneeId: userId, status: "in_progress" });
    if (r.ok) { onDone(); toast(note); } else toast.error(r.error);
  };

  return (
    <li className="mx-4 flex min-h-11 items-center gap-3 border-t border-line first:border-t-0 max-md:py-2.5">
      <Link href={a.href} className="flex min-w-0 flex-1 items-baseline gap-2.5 max-md:flex-col max-md:gap-0.5">
        <span className="truncate text-sm font-medium max-md:line-clamp-2 max-md:whitespace-normal max-md:text-base max-md:font-semibold max-md:leading-[21px]">{title}</span>
        {who && <span className="shrink-0 text-[13px] tabular-nums text-fg-muted max-md:text-[15px]">{who}{span && <span className="md:hidden">, <span className={cn("whitespace-nowrap", waiting && "font-semibold text-danger")}><TimeText>{span}</TimeText></span></span>}</span>}
      </Link>
      {span && <span className="shrink-0 max-md:hidden">{waiting ? <Pill tone="danger" look="solid" className="h-5 font-semibold tabular-nums"><TimeText>{span}</TimeText></Pill> : <span className="text-xs tabular-nums text-fg-muted"><TimeText>{span}</TimeText></span>}</span>}
      {a.callId ? (called && canEdit
        ? <Button size="sm" className={act()} onClick={async () => { const r = await markCallback(a.callId!); if (r.ok) onDone(); else toast.error(r.error); }}>{t("callback")}</Button>
        : <a href={`tel:${a.phone}`} className={act()} onClick={() => setCalled(true)}>{t("call")}</a>
      ) : a.leadId && canEdit && a.kind !== "complaint" ? (
        <span className="inline-flex shrink-0">
          <button type="button" className={act("w-[84px] rounded-r-none border-r-0 px-0 max-md:rounded-full max-md:border-r")} onClick={() => assign(me, t("take"))}>{t("take")}</button>
          <Menu>
            <MenuTrigger aria-label={t("assign")} title={t("assign")} className={act(cn("w-7 rounded-l-none px-0 max-md:hidden", main && "border-l border-accent-fg/25"))}><ChevronDown className="!size-3.5" aria-hidden /></MenuTrigger>
            <MenuContent>
              <MenuLabel>{t("assign")}</MenuLabel>
              {members.map((m) => <MenuItem key={m.userId} onSelect={() => assign(m.userId, m.name)}>{m.name}</MenuItem>)}
            </MenuContent>
          </Menu>
        </span>
      ) : <Link href={a.href} className={act()}>{t(a.kind === "unanswered" ? "answer" : a.kind === "integration" ? "fix" : "open")}</Link>}
    </li>
  );
}

/** Столбики — сегодня, пунктир — вчера. Наведение показывает точные числа, клик ведёт в звонки за этот час. */
function HourChart({ today, yesterday }: { today: number[]; yesterday: number[] }) {
  const t = useTranslations("overview");
  const from = 7, to = 23;
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const peak = Math.max(0, ...today.slice(from, to), ...yesterday.slice(from, to));
  const max = Math.max(1, peak);
  const [nowH, setNowH] = React.useState<number>();
  const [over, setOver] = React.useState<number | null>(null);
  React.useEffect(() => setNowH(Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bishkek", hour: "2-digit", hour12: false }).format(new Date()))), []);
  const text = (h: number) => t("hourReadout", { hour: `${h}:00`, today: today[h] ?? 0, yesterday: yesterday[h] ?? 0 });
  return (
    <Panel className="shrink-0" title={t("byHour")} aside={<span aria-live="polite" className="text-[13px] tabular-nums text-fg-muted">{over != null ? text(over) : ""}</span>}>
      <div className="relative flex h-[200px] items-stretch gap-1 px-3 pt-2" onMouseLeave={() => setOver(null)}>
        {peak === 0 && <p className="pointer-events-none absolute inset-x-0 top-[76px] text-center text-[13px] text-fg-muted">{t("noCalls")}</p>}
        {hours.map((h) => {
          const v = today[h] ?? 0;
          const y = yesterday[h] ?? 0;
          return (
            <Link key={h} href={`/app/calls?view=today&hour=${h}`} aria-label={text(h)} onMouseEnter={() => setOver(h)} onFocus={() => setOver(h)} onBlur={() => setOver(null)}
              className={cn("flex min-w-0 flex-1 flex-col items-center rounded-[6px]", over === h && "bg-subtle")}>
              <span className="relative mt-[18px] flex w-full flex-1 items-end justify-center">
                <span className="relative w-full max-w-[22px] rounded-t-[4px] bg-accent" style={{ height: `${(v / max) * 100}%` }}>
                  {v > 0 && <span className="absolute inset-x-0 -top-[17px] text-center text-xs font-semibold leading-4 tabular-nums">{v}</span>}
                </span>
                {y > 0 && <span className="absolute inset-x-0 border-t-2 border-dashed border-[var(--chart-ref)]" style={{ bottom: `calc(${(y / max) * 100}% - 1px)` }} />}
              </span>
              <span className={cn("font-mono text-[11px] leading-5", h === nowH ? "font-semibold text-fg" : "text-fg-muted")}>{h}</span>
            </Link>
          );
        })}
      </div>
      <div className="flex gap-4 px-4 pb-3 pt-2 text-xs leading-4 text-fg-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />{t("todayLegend")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3.5 border-t-2 border-dashed border-[var(--chart-ref)]" />{t("yesterdayLegend")}</span>
      </div>
    </Panel>
  );
}

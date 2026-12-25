"use client";
import * as React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BarChart3, Bell, BookOpen, Bot, CalendarDays, ChevronsLeft, ChevronsRight, ChevronsUpDown, CreditCard, Inbox, LayoutDashboard, LoaderCircle,
  MessagesSquare, MoreHorizontal, Phone, Plug, Search, Settings, UserCog, Users, Moon, Sun, LogOut, Keyboard, Languages, FlaskConical,
} from "lucide-react";
import { Avatar, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Tooltip, TopbarSlotsProvider, cn, toast } from "@all/ui";
import type { AiMode, AppNotification, Member } from "@all/types";
import { useHotkey } from "@/lib/use-hotkeys";
import { useRealtime } from "@/lib/use-realtime";
import { devLoginAs, logout, endSupport, setLocale } from "@/lib/actions";
import { fmtInt } from "@/lib/format";
import { LOCALES, LOCALE_NAMES } from "@/i18n/locales";
import { AiSwitch } from "./ai-switch";
import { CommandPalette } from "./command-palette";
import { NotificationsPanel } from "./notifications-panel";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { Banners, type BannerData } from "./banners";

export interface ShellProps {
  company: { name: string; branches: { id: string; name: string }[] };
  member: Pick<Member, "name" | "role" | "userId">;
  canToggleAi: boolean;
  aiMode: AiMode;
  /** null — тариф и расход у источника данных не подключены или сотруднику не нужны */
  minutes: { left: number; total: number } | null;
  /** Телефонные линии на момент загрузки: сколько занято разговором AI прямо сейчас */
  lines: { busy: number; total: number };
  counts: { leads: number; unanswered: number; chats: number };
  notifications: AppNotification[];
  banners: BannerData;
  mock: boolean;
  /** Метка «Demo Environment» */
  demoEnv: boolean;
  locale: string;
  demoUsers: { userId: string; name: string; role: string }[];
  hidden: string[];
  children: React.ReactNode;
}

type NavGroup = "main" | "ai" | "company";
/** fresh — счётчик ждущих людей (заявки, чаты): синий, потому что это новое */
type NavItem = { href: string; key: string; group: NavGroup; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; count?: number; fresh?: boolean };

const BOTTOM_NAV = ["overview", "leads", "contacts", "inbox"];

function NavIcon({ icon: Icon }: { icon: NavItem["icon"] }) {
  const { pending } = useLinkStatus();
  return pending
    ? <LoaderCircle className="size-[18px] shrink-0 animate-spin" aria-hidden />
    : <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />;
}

function Count({ n, fresh, className }: { n: number; fresh?: boolean; className?: string }) {
  return (
    <span className={cn("min-w-5 rounded-full px-1.5 text-center text-xs font-semibold leading-5 tabular-nums", fresh ? "bg-info-solid text-info-solid-fg" : "bg-active text-fg", className)}>{n}</span>
  );
}

export function AppShell(props: ShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState(props.notifications);
  const [newLeads, setNewLeads] = React.useState(props.counts.leads);
  const [busyLines, setBusyLines] = React.useState(props.lines.busy);
  const [metaSlot, setMetaSlot] = React.useState<HTMLElement | null>(null);
  const [actionSlot, setActionSlot] = React.useState<HTMLElement | null>(null);
  const slots = React.useMemo(() => ({ meta: metaSlot, action: actionSlot }), [metaSlot, actionSlot]);
  const gPressed = React.useRef<number>(0);

  React.useEffect(() => setNotifications(props.notifications), [props.notifications]);
  React.useEffect(() => setNewLeads(props.counts.leads), [props.counts.leads]);
  React.useEffect(() => setBusyLines(props.lines.busy), [props.lines]);
  React.useEffect(() => {
    try { setCollapsed(localStorage.getItem("nav:collapsed") === "1"); } catch { /* ignore */ }
  }, []);
  const toggleCollapsed = () => setCollapsed((c) => { try { localStorage.setItem("nav:collapsed", c ? "0" : "1"); } catch { /* ignore */ } return !c; });

  useRealtime((e) => {
    if (e.type === "notification") {
      setNotifications((n) => [e.notification, ...n]);
      toast(e.notification.title, { description: e.notification.body });
    }
    if (e.type === "lead.created") setNewLeads((n) => n + 1);
    if (e.type === "company.ai_mode") router.refresh();
    if (e.type === "call.created" && !e.call.endedAt) setBusyLines((n) => Math.min(n + 1, props.lines.total));
  });
  // О начале звонка приходит событие, о конце — нет: пока линия занята, раз в минуту перечитываем данные
  React.useEffect(() => {
    if (!busyLines) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 60_000);
    return () => clearInterval(id);
  }, [busyLines, router]);

  // ⌘K, G+буква, ?
  useHotkey("k", (e) => { e.preventDefault(); setPaletteOpen((o) => !o); }, { meta: true, allowInInput: true });
  useHotkey("?", () => setHelpOpen(true));
  useHotkey("/", (e) => {
    const el = document.querySelector<HTMLInputElement>("[data-page-search]");
    if (el) { e.preventDefault(); el.focus(); }
  });
  React.useEffect(() => {
    const map: Record<string, { href: string; key: string }> = {
      o: { href: "/app", key: "overview" }, z: { href: "/app/calls", key: "calls" },
      l: { href: "/app/leads", key: "leads" }, i: { href: "/app/inbox", key: "inbox" },
      a: { href: "/app/knowledge", key: "knowledge" },
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "g") { gPressed.current = Date.now(); return; }
      if (Date.now() - gPressed.current < 1200 && map[e.key] && !props.hidden.includes(map[e.key]!.key)) {
        e.preventDefault();
        gPressed.current = 0;
        router.push(map[e.key]!.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, props.hidden]);

  const all: NavItem[] = [
    { href: "/app", key: "overview", group: "main", icon: LayoutDashboard },
    { href: "/app/calls", key: "calls", group: "main", icon: Phone },
    { href: "/app/leads", key: "leads", group: "main", icon: Inbox, count: newLeads, fresh: true },
    { href: "/app/inbox", key: "inbox", group: "main", icon: MessagesSquare, count: props.counts.chats, fresh: true },
    { href: "/app/calendar", key: "calendar", group: "main", icon: CalendarDays },
    { href: "/app/contacts", key: "contacts", group: "main", icon: Users },
    { href: "/app/knowledge", key: "knowledge", group: "ai", icon: BookOpen, count: props.counts.unanswered },
    { href: "/app/assistant", key: "assistant", group: "ai", icon: Bot },
    { href: "/app/analytics", key: "analytics", group: "ai", icon: BarChart3 },
    { href: "/app/integrations", key: "integrations", group: "company", icon: Plug },
    { href: "/app/team", key: "team", group: "company", icon: UserCog },
    { href: "/app/billing", key: "billing", group: "company", icon: CreditCard },
    { href: "/app/settings", key: "settings", group: "company", icon: Settings },
  ];
  const nav = all.filter((n) => !props.hidden.includes(n.key));
  const groups = ([["main", ""], ["ai", t("nav.groupAi")], ["company", t("nav.groupCompany")]] as const)
    .map(([key, label]) => ({ key, label, items: nav.filter((n) => n.group === key) })).filter((g) => g.items.length);
  const bottom = nav.filter((n) => (props.hidden.includes("inbox") ? [...BOTTOM_NAV, "assistant"] : BOTTOM_NAV).includes(n.key));

  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  const current = nav.find((n) => isActive(n.href));
  const title = current ? t(`nav.${current.key}`) : "";
  const unread = notifications.filter((n) => !n.readAt).length;

  const setTheme = (theme: "dark" | "light") => {
    document.documentElement.dataset.theme = theme;
    document.cookie = `theme=${theme}; path=/; max-age=31536000`;
  };

  const profileMenu = (
    <>
      <MenuLabel>{t("nav.theme")}</MenuLabel>
      <MenuItem icon={<Sun />} onSelect={() => setTheme("light")}>{t("nav.themeLight")}</MenuItem>
      <MenuItem icon={<Moon />} onSelect={() => setTheme("dark")}>{t("nav.themeDark")}</MenuItem>
      <MenuSeparator />
      <MenuLabel>{t("mvp.language")}</MenuLabel>
      {/* Английская локализация не завершена — выбор временно скрыт */}
      {LOCALES.map((code) => (
        <MenuItem key={code} icon={<Languages />} onSelect={async () => { await setLocale(code); router.refresh(); }}>
          {LOCALE_NAMES[code]}{props.locale === code ? " ✓" : ""}
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuItem icon={<LogOut />} onSelect={async () => { await logout(); router.push("/login"); router.refresh(); }}>{t("nav.logout")}</MenuItem>
    </>
  );
  // Полоса, как заряд батареи, показывает остаток: то же, что подпись и число над ней
  const leftPct = props.minutes?.total ? Math.min(100, (props.minutes.left / props.minutes.total) * 100) : 0;
  const minutesCard = props.minutes && (
    <>
      <span className="flex justify-between gap-1 whitespace-nowrap text-xs leading-4">
        <span className="text-fg-muted">{t("nav.minutes")}</span>
        <span className="font-semibold tabular-nums">{t("nav.minutesOf", { left: fmtInt(props.minutes.left), total: fmtInt(props.minutes.total) })}</span>
      </span>
      <span role="img" aria-label={t("nav.minutesLeftPct", { pct: Math.round(leftPct) })} className={cn("block h-1.5 overflow-hidden rounded-full", leftPct > 0 ? "bg-active" : "bg-danger-solid")}>
        <span className={cn("block h-full rounded-full", leftPct <= 20 ? "bg-warning-solid" : "bg-accent")} style={{ width: `${leftPct}%` }} />
      </span>
    </>
  );
  const minutesCls = "flex flex-col gap-1.5 rounded-[var(--radius-card)] border border-line bg-elevated px-3 py-2.5";

  return (
    <div className="flex h-dvh overflow-hidden bg-app">
      {/* Левая навигация 224 / 56 px */}
      <nav aria-label={t("nav.main")}
        className={cn("hidden shrink-0 flex-col gap-3.5 border-r border-line bg-subtle py-2.5 transition-[width] md:flex", collapsed ? "w-[var(--nav-w-collapsed)] items-center px-2" : "w-[var(--nav-w)] px-2.5")}>
        <Menu>
          <MenuTrigger className={cn("flex min-w-0 shrink-0 items-center gap-2.5 rounded-[var(--radius-card)] p-1 text-left hover:bg-hover", !collapsed && "w-full px-1.5")}>
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-ai-solid font-display text-[17px] font-extrabold leading-none text-ai-solid-fg">A</span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] font-semibold leading-[17px]">{props.company.name}</span>
                  <span className="block truncate text-xs leading-4 text-fg-muted">{t("nav.allBranches")}</span>
                </span>
                <ChevronsUpDown className="size-4 shrink-0 text-fg-muted" aria-hidden />
              </>
            )}
          </MenuTrigger>
          <MenuContent align="start">
            <MenuLabel>{props.company.name}</MenuLabel>
            <MenuItem>{t("nav.allBranches")}</MenuItem>
            {props.company.branches.map((b) => <MenuItem key={b.id}>{b.name}</MenuItem>)}
          </MenuContent>
        </Menu>
        <div className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto [scrollbar-width:none]">
          {groups.map((g) => (
            <div key={g.key} className="flex flex-col gap-0.5">
              {g.label && !collapsed && <span className="px-3 pb-1 font-mono text-[11px] uppercase leading-4 tracking-[0.06em] text-fg-muted">{g.label}</span>}
              <ul className="flex flex-col gap-0.5">
                {g.items.map((item) => {
                  const active = isActive(item.href);
                  const label = t(`nav.${item.key}`);
                  const content = (
                    <Link href={item.href} aria-current={active ? "page" : undefined} aria-label={collapsed ? label : undefined}
                      className={cn("relative flex h-[34px] items-center gap-2.5 whitespace-nowrap rounded-full border text-sm transition-colors",
                        collapsed ? "w-10 justify-center" : "pl-3 pr-2",
                        active ? "border-line-strong bg-elevated font-semibold text-fg" : "border-transparent font-medium text-fg-secondary hover:bg-hover hover:text-fg")}>
                      <NavIcon icon={item.icon} />
                      {!collapsed && <span className="flex-1 truncate">{label}</span>}
                      {item.count ? (collapsed
                        ? <span className={cn("absolute right-1.5 top-1 size-2 rounded-full", item.fresh ? "bg-info-solid" : "bg-neutral-solid")} />
                        : <Count n={item.count} fresh={item.fresh} />) : null}
                    </Link>
                  );
                  return <li key={item.key}>{collapsed ? <Tooltip content={label} side="right">{content}</Tooltip> : content}</li>;
                })}
              </ul>
            </div>
          ))}
        </div>
        {!collapsed && minutesCard && (props.hidden.includes("billing")
          ? <div className={minutesCls}>{minutesCard}</div>
          : <Link href="/app/billing" className={cn(minutesCls, "transition-colors hover:border-line-strong")}>{minutesCard}</Link>)}
        <div className={cn("flex shrink-0 items-center gap-1", collapsed ? "flex-col" : "w-full")}>
          <Menu>
            <MenuTrigger className={cn("flex min-w-0 items-center gap-2 rounded-full p-1 text-left hover:bg-hover", !collapsed && "flex-1")}>
              <Avatar name={props.member.name} me className="size-[30px] text-[11px] font-semibold" />
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold leading-[17px] tracking-[-0.01em]">{props.member.name}</span>
                  <span className="block truncate text-xs leading-4 text-fg-muted">{t(`enums.role.${props.member.role}`)}</span>
                </span>
              )}
            </MenuTrigger>
            <MenuContent align="start">
              <MenuItem icon={<Keyboard />} shortcut="?" onSelect={() => setHelpOpen(true)}>{t("nav.shortcuts")}</MenuItem>
              <MenuSeparator />
              {props.mock && (
                <>
                  <MenuLabel>{t("nav.devRole")}</MenuLabel>
                  {props.demoUsers.map((u) => (
                    <MenuItem key={u.userId} onSelect={async () => { await devLoginAs(u.userId); router.refresh(); }}>
                      {u.name} · {t(`enums.role.${u.role}`)}
                    </MenuItem>
                  ))}
                  <MenuSeparator />
                </>
              )}
              {profileMenu}
            </MenuContent>
          </Menu>
          <button type="button" onClick={toggleCollapsed} aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
            className="inline-flex size-[30px] shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg">
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          </button>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Верхняя полоса 52 px: заголовок экрана, поиск, режим AI, уведомления и главная кнопка экрана (её передаёт PageHeader) */}
        <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-3 border-b border-line bg-app px-4 max-md:h-[60px] max-md:gap-2">
          <h1 className={cn("min-w-0 truncate font-display text-[22px] font-bold leading-7 tracking-[-0.03em]", title.length > 13 ? "max-md:line-clamp-2 max-md:whitespace-normal max-md:text-lg max-md:leading-[21px]" : "max-md:text-[26px] max-md:leading-8")}>{title}</h1>
          <div ref={setMetaSlot} className="min-w-0 truncate pt-[3px] text-[13px] tabular-nums text-fg-muted empty:hidden max-md:hidden" />
          {props.demoEnv && (
            <Tooltip content={t("mvp.demoEnvHint")}>
              <span data-testid="demo-env" className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-neutral px-2.5 text-xs font-medium text-fg-secondary max-md:size-6 max-md:justify-center max-md:px-0">
                <FlaskConical className="size-3" aria-hidden /><span className="max-md:sr-only">{t("mvp.demoEnv")}</span>
              </span>
            </Tooltip>
          )}
          <button type="button" onClick={() => setPaletteOpen(true)} aria-label={t("common.search")}
            className="ml-auto flex h-8 w-[264px] min-w-8 shrink items-center gap-2 overflow-hidden rounded-full border border-line bg-subtle px-3 text-[13px] text-fg-muted transition-colors hover:border-line-strong max-lg:size-[34px] max-lg:shrink-0 max-lg:justify-center max-lg:border-transparent max-lg:bg-transparent max-lg:px-0 max-md:hidden">
            <Search className="size-4 shrink-0 max-md:size-5" aria-hidden />
            <span className="flex-1 truncate text-left max-lg:hidden">{t("common.searchHint")}</span>
            <span className="font-mono text-xs max-lg:hidden" aria-hidden>⌘K</span>
          </button>
          <span className="ml-auto md:hidden" />
          <AiSwitch mode={props.aiMode} disabled={!props.canToggleAi} lines={{ busy: busyLines, total: props.lines.total }} />
          <button type="button" onClick={() => setNotifOpen(true)} aria-label={unread ? t("notifications.titleUnread", { count: unread }) : t("notifications.title")}
            className="relative inline-flex size-[34px] shrink-0 items-center justify-center rounded-full hover:bg-hover max-md:size-10">
            <Bell className="size-[18px] max-md:size-5" strokeWidth={1.75} aria-hidden />
            {unread > 0 && <span aria-hidden className="absolute right-px top-0.5 min-w-4 rounded-full bg-info-solid px-1 text-center text-[10px] font-bold leading-4 tabular-nums text-info-solid-fg">{unread}</span>}
          </button>
          {/* На телефоне от главной кнопки остаётся иконка: подпись читает экранный диктор */}
          <div ref={setActionSlot} className="flex shrink-0 items-center gap-1.5 empty:hidden max-md:[&_button]:size-10 max-md:[&_button]:justify-center max-md:[&_button]:gap-0 max-md:[&_button]:px-0 max-md:[&_button]:text-[0px]" />
        </header>
        {props.banners.support && (
          <div className="flex min-h-9 shrink-0 items-center justify-center gap-3 bg-warning-bg px-4 text-[13px] text-warning">
            {t("banners.support")}
            <button type="button" className="font-bold underline underline-offset-[3px]" onClick={async () => { await endSupport(); router.refresh(); }}>{t("banners.endSupport")}</button>
          </div>
        )}
        <Banners data={props.banners} aiMode={props.aiMode} canToggleAi={props.canToggleAi} />
        <TopbarSlotsProvider value={slots}>
          <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-app pb-[68px] md:pb-0">{props.children}</main>
        </TopbarSlotsProvider>
      </div>

      {/* Мобильная нижняя навигация */}
      <nav aria-label={t("nav.bottom")} className="fixed inset-x-0 bottom-0 z-30 flex h-[68px] items-stretch border-t border-line bg-elevated px-2 pb-2 pt-1.5 md:hidden">
        {bottom.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link key={item.key} href={item.href} aria-current={active ? "page" : undefined}
              className={cn("relative flex min-w-fit flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] text-xs leading-4", active ? "bg-active font-semibold text-fg" : "font-medium text-fg-muted")}>
              <Icon className="size-[22px]" strokeWidth={1.75} /><span className="max-w-full truncate">{t(`nav.${item.key}`)}</span>
              {item.count ? <Count n={item.count} fresh={item.fresh} className="absolute left-1/2 top-0.5 ml-1.5 min-w-[18px] px-1 text-[11px] font-bold leading-[18px]" /> : null}
            </Link>
          );
        })}
        <Menu>
          <MenuTrigger className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] text-xs font-medium leading-4 text-fg-muted">
            <MoreHorizontal className="size-[22px]" strokeWidth={1.75} />{t("nav.more")}
          </MenuTrigger>
          <MenuContent>
            <MenuItem icon={<Search />} onSelect={() => setPaletteOpen(true)}>{t("common.search")}</MenuItem>
            {nav.filter((n) => !bottom.includes(n)).map((n) => {
              const Icon = n.icon;
              return <MenuItem key={n.key} icon={<Icon />} onSelect={() => router.push(n.href)}>{t(`nav.${n.key}`)}</MenuItem>;
            })}
            <MenuSeparator />
            {profileMenu}
          </MenuContent>
        </Menu>
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} canToggleAi={props.canToggleAi}
        canPublish={props.member.role === "owner"} hidden={props.hidden} />
      <NotificationsPanel open={notifOpen} onOpenChange={setNotifOpen} items={notifications} onRead={(ids) => setNotifications((list) => list.map((n) => (!ids || ids.includes(n.id) ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)))} />
      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}

import { parsePhoneNumberFromString } from "libphonenumber-js";
import type { Currency, Weekday } from "@all/types";
import type { Locale } from "@/i18n/locales";

/** Lead history stores full snapshots in Django and status strings in mock data. */
export function leadEventStatus(value: unknown): string | undefined {
  const status = value && typeof value === "object" && "status" in value ? value.status : value;
  return typeof status === "string" ? status : undefined;
}

export const COMPANY_TZ_DEFAULT = "Asia/Bishkek";

/** E.164 → национальный формат для показа */
export function formatPhone(e164?: string | null): string {
  if (!e164) return "";
  const p = parsePhoneNumberFromString(e164);
  return p ? p.formatInternational() : e164;
}

/** Ввод пользователя → E.164 (KG по умолчанию) */
export function toE164(input: string, country: "KG" | "KZ" | "RU" = "KG"): string | null {
  const p = parsePhoneNumberFromString(input, country);
  return p?.isValid() ? p.number : null;
}

const UNIT: Record<Currency, string> = { KGS: "сом", KZT: "₸", RUB: "₽", USD: "$" };
export const currencyUnit = (currency: Currency) => UNIT[currency];

export function formatMoney(minor: number, currency: Currency): string {
  const v = minor / 100;
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: v % 1 === 0 ? 0 : 2 }).format(v)} ${UNIT[currency]}`;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Дни недели по порядку, с понедельника: короткие названия — в enums.weekday */
export const WEEKDAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/*
 * Даты и сроки на языке интерфейса. Русские собирает Intl, кыргызские — мы сами: в Chrome данных для ky нет,
 * он молча пишет по-английски, а сервер — по-кыргызски. Компоненты берут эти функции из useFormat().
 */
const KY = {
  months: ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"],
  short: ["янв.", "фев.", "мар.", "апр.", "май", "июн.", "июл.", "авг.", "сен.", "окт.", "ноя.", "дек."],
  weekdays: ["жекшемби", "дүйшөмбү", "шейшемби", "шаршемби", "бейшемби", "жума", "ишемби"],
};
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
type At = string | number | Date;
/** Календарная дата в часовом поясе компании */
function dateParts(at: At, tz: string) {
  const [y, m, d] = dayKeyInTz(new Date(at).toISOString(), tz).split("-").map(Number) as [number, number, number];
  return { y, m: m - 1, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}
const ruDate = (at: At, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ru-RU", { timeZone: tz, ...o }).format(new Date(at));

const rtf = new Intl.RelativeTimeFormat("ru", { numeric: "auto", style: "short" });

export function relativeTime(iso: string, now = Date.now(), locale: Locale = "ru"): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const ky = (n: number, unit: string, later: string) => (n < 0 ? `${-n} ${unit} мурун` : `${n} ${later} кийин`);
  if (abs < 45) return locale === "ky" ? "азыр эле" : "только что";
  if (abs < 3600) { const n = Math.round(diff / 60); return locale === "ky" ? ky(n, "мүн.", "мүнөттөн") : rtf.format(n, "minute"); }
  if (abs < 86400) { const n = Math.round(diff / 3600); return locale === "ky" ? ky(n, "саат", "сааттан") : rtf.format(n, "hour"); }
  if (abs < 86400 * 7) { const n = Math.round(diff / 86400); return locale === "ky" ? (n === -1 ? "кечээ" : n === 1 ? "эртең" : ky(n, "күн", "күндөн")) : rtf.format(n, "day"); }
  return formatDate(iso, COMPANY_TZ_DEFAULT, locale);
}

/** «22 дек., 14:19» */
export function formatDateTime(iso: string, tz = COMPANY_TZ_DEFAULT, locale: Locale = "ru"): string {
  if (locale === "ky") { const p = dateParts(iso, tz); return `${p.d}-${KY.short[p.m]}, ${formatTime(iso, tz)}`; }
  return ruDate(iso, tz, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** «25 дек. 2026 г.» */
export function formatDate(iso: string, tz = COMPANY_TZ_DEFAULT, locale: Locale = "ru"): string {
  if (locale === "ky") { const p = dateParts(iso, tz); return `${p.y}-ж. ${p.d}-${KY.short[p.m]}`; }
  return ruDate(iso, tz, { day: "numeric", month: "short", year: "numeric" });
}

export function formatTime(iso: string, tz = COMPANY_TZ_DEFAULT): string {
  return ruDate(iso, tz, { hour: "2-digit", minute: "2-digit" });
}

/** «1 декабря»; год — только если он не текущий */
export function formatDay(iso: string, tz = COMPANY_TZ_DEFAULT, now = Date.now(), locale: Locale = "ru"): string {
  const year = dayKeyInTz(iso, tz).slice(0, 4) !== dayKeyInTz(new Date(now).toISOString(), tz).slice(0, 4);
  if (locale === "ky") { const p = dateParts(iso, tz); return `${year ? `${p.y}-ж. ` : ""}${p.d}-${KY.months[p.m]}`; }
  return ruDate(iso, tz, { day: "numeric", month: "long", ...(year && { year: "numeric" }) });
}

/** «25 декабря» */
export function formatDayMonth(at: At, tz = COMPANY_TZ_DEFAULT, locale: Locale = "ru"): string {
  if (locale === "ky") { const p = dateParts(at, tz); return `${p.d}-${KY.months[p.m]}`; }
  return ruDate(at, tz, { day: "numeric", month: "long" });
}

/** «Пятница, 25 декабря» */
export function formatWeekday(at: At, tz = COMPANY_TZ_DEFAULT, locale: Locale = "ru"): string {
  if (locale === "ky") return `${cap(KY.weekdays[dateParts(at, tz).dow]!)}, ${formatDayMonth(at, tz, locale)}`;
  return cap(ruDate(at, tz, { weekday: "long", day: "numeric", month: "long" }));
}

/** «21–27 декабря», «28 декабря – 3 января» */
export function formatDayRange(from: At, to: At, tz = COMPANY_TZ_DEFAULT, locale: Locale = "ru"): string {
  if (locale === "ky") {
    const a = dateParts(from, tz), b = dateParts(to, tz);
    return a.m === b.m && a.y === b.y ? `${a.d}–${b.d}-${KY.months[b.m]}` : `${a.d}-${KY.months[a.m]} – ${b.d}-${KY.months[b.m]}`;
  }
  return new Intl.DateTimeFormat("ru-RU", { timeZone: tz, day: "numeric", month: "long" }).formatRange(new Date(from), new Date(to));
}

/** «Декабрь», «Январь 2027 г.»: год — только если он не текущий, это решает вызывающий */
export function formatMonth(at: At, withYear: boolean, tz = COMPANY_TZ_DEFAULT, locale: Locale = "ru"): string {
  if (locale === "ky") { const p = dateParts(at, tz); return withYear ? `${p.y}-ж., ${KY.months[p.m]}` : cap(KY.months[p.m]!); }
  return cap(ruDate(at, tz, { month: "long", ...(withYear && { year: "numeric" }) }));
}

/** Время в списке: сегодня — «14:19», раньше — «22 дек., 14:19» */
export function formatListTime(iso: string, tz = COMPANY_TZ_DEFAULT, now = Date.now(), locale: Locale = "ru"): string {
  return dayKeyInTz(iso, tz) === dayKeyInTz(new Date(now).toISOString(), tz) ? formatTime(iso, tz) : formatDateTime(iso, tz, locale);
}

/** Час в часовом поясе компании (0–23) */
export function hourInTz(iso: string, tz = COMPANY_TZ_DEFAULT): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(new Date(iso))) % 24;
}

export function dayKeyInTz(iso: string, tz = COMPANY_TZ_DEFAULT): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Длительность словами для сроков и ожидания: «11 мин», «2 ч 41 мин», «4 дня» */
export const formatSpan = (ms: number) => spanIn(ms, "ru");
function spanIn(ms: number, locale: Locale): string {
  const [minute, hour] = locale === "ky" ? ["мүн", "саат"] : ["мин", "ч"];
  const min = Math.max(1, Math.round(Math.abs(ms) / 60_000));
  if (min < 60) return `${min} ${minute}`;
  if (min < 24 * 60) {
    const h = Math.floor(min / 60), m = min % 60;
    return m && h < 10 ? `${h} ${hour} ${m} ${minute}` : `${h} ${hour}`;
  }
  const d = Math.round(min / (24 * 60));
  return locale === "ky" ? `${d} күн` : `${d} ${plural(d, "день", "дня", "дней")}`;
}

export const fmtInt = (n: number) => new Intl.NumberFormat("ru-RU").format(n);

/** Те же функции, привязанные к языку интерфейса */
const bind = (locale: Locale) => ({
  relativeTime: (iso: string, now?: number) => relativeTime(iso, now, locale),
  formatDateTime: (iso: string, tz?: string) => formatDateTime(iso, tz, locale),
  formatDate: (iso: string, tz?: string) => formatDate(iso, tz, locale),
  formatDay: (iso: string, tz?: string, now?: number) => formatDay(iso, tz, now, locale),
  formatDayMonth: (at: At, tz?: string) => formatDayMonth(at, tz, locale),
  formatWeekday: (at: At, tz?: string) => formatWeekday(at, tz, locale),
  formatDayRange: (from: At, to: At, tz?: string) => formatDayRange(from, to, tz, locale),
  formatMonth: (at: At, withYear: boolean, tz?: string) => formatMonth(at, withYear, tz, locale),
  formatListTime: (iso: string, tz?: string, now?: number) => formatListTime(iso, tz, now, locale),
  formatSpan: (ms: number) => spanIn(ms, locale),
});
export const FORMATS: Record<Locale, ReturnType<typeof bind>> = { ru: bind("ru"), ky: bind("ky") };

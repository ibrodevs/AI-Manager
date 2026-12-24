/** Calendar wall time follows the company, independent of the browser's timezone. */
export function calendarClock(timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const offset = (t: number) => {
    const p = Object.fromEntries(formatter.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - Math.floor(t / 1000) * 1000;
  };
  const fromLocal = (wall: number) => { let utc = wall; for (let i = 0; i < 3; i++) utc = wall - offset(utc); return utc; };
  const localDate = (t: number) => new Date(t + offset(t));
  const dayStart = (t: number) => { const d = localDate(t); return fromLocal(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
  return { fromLocal, localDate, dayStart, timezone };
}

/** Сетка календаря: слот 15 минут, рабочий день с 8 до 21 */
export const SLOT_MIN = 15;
export const DAY_HOURS = [8, 21] as const;

/** Ближайшее свободное время с точностью до слота. Не помещается до вечера — с 9:00 следующего дня. */
export function nextFree(dayStart: (t: number) => number, busy: { startsAt: string; endsAt: string }[], minutes: number, now = Date.now()): number {
  const MIN = 60_000, HOUR = 60 * MIN, [from, to] = DAY_HOURS;
  const slot = (t: number) => Math.ceil(t / (SLOT_MIN * MIN)) * SLOT_MIN * MIN;
  const need = Math.min(minutes, (to - from - 1) * 60) * MIN;
  let at = slot(now + MIN);
  for (;;) {
    const day = dayStart(at);
    if (at < day + from * HOUR) at = day + (from + 1) * HOUR;
    if (at + need > day + to * HOUR) { at = dayStart(day + 36 * HOUR) + (from + 1) * HOUR; continue; }
    const hit = busy.find((a) => Date.parse(a.startsAt) < at + need && Date.parse(a.endsAt) > at);
    if (!hit) return at;
    at = slot(Date.parse(hit.endsAt));
  }
}

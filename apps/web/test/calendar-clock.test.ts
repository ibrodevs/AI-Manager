import { describe, it, expect } from "vitest";
import { calendarClock, nextFree } from "../lib/calendar-clock";
describe("company calendar timezone", () => {
  it("uses Bishkek, Almaty and Moscow midnights instead of browser timezone", () => {
    const t = Date.parse("2026-11-10T12:00:00Z");
    for (const [tz, expected] of [["Asia/Bishkek", "2026-11-09T18:00:00.000Z"], ["Asia/Almaty", "2026-11-09T19:00:00.000Z"], ["Europe/Moscow", "2026-11-09T21:00:00.000Z"]]) {
      expect(new Date(calendarClock(tz!).dayStart(t)).toISOString()).toBe(expected);
    }
  });
  it("handles different summer and winter offsets", () => {
    const clock = calendarClock("Europe/Berlin");
    expect(new Date(clock.dayStart(Date.parse("2026-07-10T12:00:00Z"))).toISOString()).toBe("2026-07-09T22:00:00.000Z");
    expect(new Date(clock.dayStart(Date.parse("2026-11-10T12:00:00Z"))).toISOString()).toBe("2026-11-09T23:00:00.000Z");
  });
});

describe("nextFree: время, которое предлагает «Записать» из заявки", () => {
  const { dayStart } = calendarClock("Asia/Bishkek");
  const at = (hhmm: string, day = "2026-12-24") => `${day}T${hhmm}:00+06:00`;
  const free = (now: string, busy: [string, string][], minutes = 30) =>
    new Date(nextFree(dayStart, busy.map(([startsAt, endsAt]) => ({ startsAt: at(startsAt), endsAt: at(endsAt) })), minutes, Date.parse(at(now)))).toISOString();
  const iso = (hhmm: string, day?: string) => new Date(at(hhmm, day)).toISOString();

  it("ближайшая четверть часа, если никого нет", () => {
    expect(free("14:38", [])).toBe(iso("14:45"));
  });
  it("обходит занятое время, а не ставит запись поверх", () => {
    expect(free("14:38", [["15:00", "15:40"]])).toBe(iso("15:45"));
    expect(free("14:38", [["15:15", "16:00"]])).toBe(iso("14:45"));
    expect(free("14:38", [["15:30", "16:00"], ["14:00", "15:10"]], 60)).toBe(iso("16:00"));
  });
  it("вечером и ночью — утро следующего рабочего дня", () => {
    expect(free("20:50", [])).toBe(iso("09:00", "2026-12-25"));
    expect(free("05:00", [])).toBe(iso("09:00"));
    expect(free("19:00", [], 180)).toBe(iso("09:00", "2026-12-25"));
  });
  it("услуга длиннее рабочего дня не зацикливает поиск", () => {
    expect(free("14:00", [], 5000)).toBe(iso("09:00", "2026-12-25"));
  });
});

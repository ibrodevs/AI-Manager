import { describe, expect, it } from "vitest";
import { FORMATS } from "@/lib/format";

const { ru, ky } = FORMATS;
const now = Date.parse("2026-12-25T05:05:00Z"); // 11:05 в Бишкеке
const ago = (ms: number) => new Date(now - ms).toISOString();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

describe("даты и сроки на языке интерфейса", () => {
  it("сколько прошло", () => {
    expect([10_000, 5 * MIN, 3 * HOUR, DAY, 3 * DAY].map((x) => ky.relativeTime(ago(x), now))).toEqual(["азыр эле", "5 мүн. мурун", "3 саат мурун", "кечээ", "3 күн мурун"]);
    expect([10_000, 5 * MIN, 3 * HOUR, DAY, 3 * DAY].map((x) => ru.relativeTime(ago(x), now))).toEqual(["только что", "5 мин. назад", "3 ч назад", "вчера", "3 дн. назад"]);
    expect([5 * MIN, 2 * HOUR, DAY, 2 * DAY].map((x) => ky.relativeTime(ago(-x), now))).toEqual(["5 мүнөттөн кийин", "2 сааттан кийин", "эртең", "2 күндөн кийин"]);
  });
  it("дата, время и период", () => {
    const iso = "2026-12-25T05:05:00Z";
    expect(ky.formatDateTime(iso)).toBe("25-дек., 11:05");
    expect(ky.formatDate(iso)).toBe("2026-ж. 25-дек.");
    expect(ky.formatDay(iso, undefined, now)).toBe("25-декабрь");
    expect(ky.formatDay("2025-03-08T05:00:00Z", undefined, now)).toBe("2025-ж. 8-март");
    expect(ky.formatWeekday(iso)).toBe("Жума, 25-декабрь");
    expect(ru.formatWeekday(iso)).toBe("Пятница, 25 декабря");
    expect(ky.formatDayRange("2026-12-21T05:00:00Z", "2026-12-27T05:00:00Z")).toBe("21–27-декабрь");
    expect(ky.formatDayRange("2026-12-28T05:00:00Z", "2027-01-03T05:00:00Z")).toBe("28-декабрь – 3-январь");
    expect([ky.formatMonth(iso, false), ky.formatMonth(iso, true)]).toEqual(["Декабрь", "2026-ж., декабрь"]);
    expect([ru.formatMonth(iso, false), ru.formatMonth(iso, true)]).toEqual(["Декабрь", "Декабрь 2026 г."]);
  });
  it("дату берёт по часам компании, а не по UTC", () => {
    expect(ky.formatWeekday("2026-12-25T19:30:00Z", "Asia/Bishkek")).toBe("Ишемби, 26-декабрь");
    expect(ky.formatWeekday("2026-12-25T19:30:00Z", "Europe/Moscow")).toBe("Жума, 25-декабрь");
  });
  it("длительность словами", () => {
    expect([11 * MIN, 161 * MIN, 12 * HOUR + 5 * MIN, 4 * DAY].map((x) => ky.formatSpan(x))).toEqual(["11 мүн", "2 саат 41 мүн", "12 саат", "4 күн"]);
    expect([11 * MIN, 161 * MIN, 4 * DAY].map((x) => ru.formatSpan(x))).toEqual(["11 мин", "2 ч 41 мин", "4 дня"]);
  });
});

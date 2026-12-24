import { describe, expect, it } from "vitest";
import { slaOf } from "../components/leads/use-sla";
import { formatDay, formatListTime, formatSpan } from "../lib/format";
import { trackPaths } from "../lib/track-paths";

const now = Date.parse("2026-12-24T14:20:00+06:00");
const ago = (min: number) => new Date(now - min * 60_000).toISOString();
const TZ = "Asia/Bishkek";

describe("срок заявки", () => {
  const lead = { status: "new" as const, assigneeId: undefined, createdAt: ago(30), dueAt: ago(9) };

  it("тревога — только пока заявку никто не взял", () => {
    expect(slaOf(lead, now)).toMatchObject({ kind: "late", label: "9 мин" });
    expect(slaOf({ ...lead, assigneeId: "u1", status: "in_progress" }, now)).toMatchObject({ kind: "age", label: "30 мин" });
  });
  it("до срока показывает, сколько осталось", () => {
    expect(slaOf({ ...lead, dueAt: ago(-25) }, now)).toMatchObject({ kind: "left", label: "25 мин" });
  });
  it("у закрытых заявок и заявок без срока отметки нет", () => {
    expect(slaOf({ ...lead, status: "won" }, now)).toBeNull();
    expect(slaOf({ ...lead, status: "lost" }, now)).toBeNull();
    expect(slaOf({ ...lead, dueAt: undefined }, now)).toBeNull();
  });
});

describe("время словами", () => {
  it("склоняет дни и не дробит долгие промежутки", () => {
    const min = 60_000, h = 60 * min, d = 24 * h;
    expect([10_000, 11 * min, h, 2 * h + 41 * min, 19 * h + 20 * min, d, 3 * d, 13 * d].map(formatSpan))
      .toEqual(["1 мин", "11 мин", "1 ч", "2 ч 41 мин", "19 ч", "1 день", "3 дня", "13 дней"]);
  });
  it("в списке сегодняшние звонки — только время, остальные с датой", () => {
    expect(formatListTime(ago(5), TZ, now)).toBe("14:15");
    expect(formatListTime(ago(24 * 60), TZ, now)).toMatch(/^23 дек\.,? 14:20$/);
  });
  it("год пишет, только когда он не текущий", () => {
    expect(formatDay("2026-12-01T10:00:00+06:00", TZ, now)).toBe("1 декабря");
    expect(formatDay("2025-12-01T10:00:00+06:00", TZ, now)).toMatch(/^1 декабря 2025/);
  });
});

describe("дорожка разговора", () => {
  const turns = [
    { seq: 1, speaker: "ai" as const, startMs: 0, endMs: 4000 },
    { seq: 2, speaker: "caller" as const, startMs: 5000, endMs: 5010 },
    { seq: 3, speaker: "operator" as const, startMs: 8000, endMs: 10_000 },
  ];
  const strokes = (d: string) => [...d.matchAll(/M([\d.]+) ([\d.]+)v(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), len: Number(m[3]) }));

  it("наша сторона сверху, клиент снизу, пауза остаётся пустой", () => {
    const p = trackPaths(turns, 10_000, 200, 40);
    expect(strokes(p.ai).every((s) => s.y < 20 && s.len < 0 && s.x <= 80)).toBe(true);
    expect(strokes(p.caller).every((s) => s.y > 20 && s.len > 0)).toBe(true);
    expect(strokes(p.operator).every((s) => s.y < 20 && s.x >= 160)).toBe(true);
  });
  it("короткое «да» не пропадает, штрихи не выходят за край", () => {
    const p = trackPaths(turns, 10_000, 200, 40);
    expect(strokes(p.caller)).toHaveLength(1);
    expect([...strokes(p.ai), ...strokes(p.caller), ...strokes(p.operator)].every((s) => s.x >= 0 && s.x < 200 && s.y + s.len >= 0 && s.y + s.len <= 40)).toBe(true);
  });
  it("без длительности или ширины рисовать нечего", () => {
    expect(trackPaths(turns, 0, 200, 40)).toEqual({ ai: "", operator: "", caller: "" });
    expect(trackPaths(turns, 10_000, 0, 40)).toEqual({ ai: "", operator: "", caller: "" });
  });
});

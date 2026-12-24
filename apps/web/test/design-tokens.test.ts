import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Контраст считаем по самим токенам: поменяли цвет — тест скажет, какая пара перестала читаться
const css = readFileSync(fileURLToPath(new URL("../../../packages/ui/src/tokens.css", import.meta.url)), "utf8");
const vars = (block: string) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
const between = (from: string) => { const i = css.indexOf("{", css.indexOf(from)); return css.slice(i, css.indexOf("\n}", i)); };
const light = vars(between('[data-theme="light"]'));
const dark = { ...light, ...vars(between('[data-theme="dark"] {')) };

type Rgb = [number, number, number];
const parse = (v: string): { rgb: Rgb; a: number } => {
  if (v.startsWith("#")) return { rgb: [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as Rgb, a: 1 };
  const [r, g, b, a = 1] = v.match(/[\d.]+/g)!.map(Number);
  return { rgb: [r!, g!, b!], a };
};
/** Полупрозрачная подложка тёмной темы лежит на поверхности: считаем то, что видит глаз */
const flat = (t: Record<string, string>, name: string, base: string): Rgb => {
  const top = parse(t[name]!), under = parse(t[base]!).rgb;
  return top.rgb.map((c, i) => c * top.a + under[i]! * (1 - top.a)) as Rgb;
};
const lum = (c: Rgb) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe.each([["светлая", light], ["тёмная", dark]] as const)("%s тема: контраст", (_, t) => {
  const surfaces = ["--bg", "--bg-subtle", "--bg-elevated"];
  const statuses = ["info", "ai", "warning", "success", "danger"];
  const low = (pairs: [string, number, number][]) => pairs.filter(([, value, min]) => value < min).map(([name, value]) => `${name}: ${value.toFixed(2)}`);

  it("текст читается на всех поверхностях", () => {
    const text = ["--text", "--text-secondary", "--text-muted", "--text-faint", "--link", ...statuses.map((s) => `--${s}`)];
    expect(low(text.flatMap((c) => surfaces.map((s) => [`${c} на ${s}`, contrast(flat(t, c, s), flat(t, s, s)), 4.5] as [string, number, number])))).toEqual([]);
  });
  it("статусы читаются на своих подложках и заливках", () => {
    expect(low(statuses.flatMap((s) => [
      ...surfaces.map((b) => [`--${s} на --${s}-bg поверх ${b}`, contrast(flat(t, `--${s}`, b), flat(t, `--${s}-bg`, b)), 4.5] as [string, number, number]),
      [`--${s}-solid-fg на --${s}-solid`, contrast(flat(t, `--${s}-solid-fg`, "--bg"), flat(t, `--${s}-solid`, "--bg")), 4.5],
    ]))).toEqual([]);
    expect(low([["neutral", contrast(flat(t, "--neutral-solid-fg", "--bg"), flat(t, "--neutral-solid", "--bg")), 4.5], ["accent", contrast(flat(t, "--accent-fg", "--bg"), flat(t, "--accent", "--bg")), 4.5]])).toEqual([]);
  });
  it("приглушённый текст читается в открытой строке, а услуги в календаре — на своём цвете", () => {
    expect(low([
      ...["--text", "--text-muted"].map((c) => [`${c} на --bg-selected`, contrast(flat(t, c, "--bg"), flat(t, "--bg-selected", "--bg")), 4.5] as [string, number, number]),
      ...[1, 2, 3, 4, 5, 6].map((n) => [`--text на --cal-${n}`, contrast(flat(t, "--text", "--bg"), flat(t, `--cal-${n}`, "--bg")), 4.5] as [string, number, number]),
    ])).toEqual([]);
  });
  it("рамка фокуса и дорожка разговора видны на фоне", () => {
    expect(low(["--focus", "--speaker-ai", "--speaker-caller", "--speaker-operator"].flatMap((c) => ["--bg", "--bg-subtle"].map((s) => [`${c} на ${s}`, contrast(flat(t, c, s), flat(t, s, s)), 3] as [string, number, number])))).toEqual([]);
  });
});

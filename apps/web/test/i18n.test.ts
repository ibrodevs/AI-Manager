import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { BLOCKS, LANGUAGE_OPTIONS } from "@all/dialog";
import ky from "@/messages/ky.json";
import ru from "@/messages/ru.json";

type Tree = { [key: string]: Tree | string } | string[];
const leaves = (tree: Tree, prefix = ""): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [[prefix + k, v] as [string, string]] : leaves(v as Tree, `${prefix}${k}.`)));
/** Подстановки текста: {name}, {count, plural, …} */
const args = (text: string) => [...new Set([...text.matchAll(/\{(\w+)(?=[,}])/g)].map((m) => m[1]!))].sort();

describe("переводы", () => {
  const { questionnaire, ...kyrgyz } = ky;
  const russian = new Map(leaves(ru as unknown as Tree));
  const translated = new Map(leaves(kyrgyz as unknown as Tree));

  it("в ky.json те же ключи, что в ru.json", () => {
    expect([...russian.keys()].filter((k) => !translated.has(k)), "нет в ky.json").toEqual([]);
    expect([...translated.keys()].filter((k) => !russian.has(k)), "лишние в ky.json").toEqual([]);
  });

  it("подстановки в переводе не потеряны", () => {
    expect([...russian].filter(([k, v]) => String(args(v)) !== String(args(translated.get(k) ?? ""))).map(([k]) => k)).toEqual([]);
  });

  it("каждое поле анкеты названо по-кыргызски", () => {
    const fields = questionnaire.fields as Record<string, Record<string, { label?: string; hint?: string }>>;
    const missing = BLOCKS.flatMap((b) => [
      ...(b.key in questionnaire.blocks ? [] : [`blocks.${b.key}`]),
      ...b.fields.filter((f) => { const [block, field] = f.key.split(".") as [string, string]; const x = fields[block]?.[field]; return !x?.label || !x.hint; }).map((f) => `fields.${f.key}`),
    ]);
    expect(missing).toEqual([]);
    expect(LANGUAGE_OPTIONS.filter((o) => !(o.code in questionnaire.languages))).toEqual([]);
  });
});

describe("тексты интерфейса", () => {
  const root = path.resolve(__dirname, "../components");
  const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));

  // Комментарии на русском — норма; строка на русском означает, что её не увидят на другом языке
  it("в components нет кириллицы вне комментариев: тексты живут в messages", () => {
    const found = files.flatMap((file) => {
      const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const out: string[] = [];
      const visit = (node: ts.Node) => {
        const text = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node) || ts.isJsxText(node) || ts.isRegularExpressionLiteral(node) ? node.text : "";
        if (/[А-Яа-яЁёӨөҮүҢң]/.test(text)) out.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${text.trim()}`);
        ts.forEachChild(node, visit);
      };
      visit(source);
      return out;
    });
    expect(files.length).toBeGreaterThan(40);
    expect(found).toEqual([]);
  });
});

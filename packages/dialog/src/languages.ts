/** Коды языков в анкете и опубликованном снимке. */
export const LANGUAGE_OPTIONS = [
  { code: "ru", label: "Русский" },
  { code: "ky", label: "Кыргызский" },
  { code: "kk", label: "Казахский" },
  { code: "en", label: "Английский" },
  { code: "uz", label: "Узбекский" },
  { code: "tg", label: "Таджикский" },
  { code: "tr", label: "Турецкий" },
  { code: "zh", label: "Китайский" },
] as const;

/** Старые анкеты хранят строки с запятой, строки с переносами либо массивы. */
export function parseLanguages(value: unknown): string[] {
  const parts = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const result: string[] = [];
  for (const part of parts) {
    if (typeof part !== "string") continue;
    for (const item of part.split(/[,;\n]+/)) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const known = LANGUAGE_OPTIONS.find((option) => option.code === trimmed.toLowerCase());
      const code = known?.code ?? trimmed;
      if (!result.includes(code)) result.push(code);
    }
  }
  return result;
}

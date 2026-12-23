import { BLOCKS, type FieldValues } from "@all/dialog";
import type { LaunchState } from "./data/types";

export const LAST_STEP = 10;

/** Поля шага: блоки анкеты, которые заполняются на этом шаге */
export const STEP_FIELDS: Record<number, string[]> = {
  3: BLOCKS.find((b) => b.id === 1)!.fields.map((f) => f.key).filter((k) => k !== "company.sphere"),
  4: BLOCKS.find((b) => b.id === 2)!.fields.map((f) => f.key),
  6: [...BLOCKS.find((b) => b.id === 5)!.fields.slice(0, 3), ...BLOCKS.find((b) => b.id === 10)!.fields.slice(0, 3), ...BLOCKS.find((b) => b.id === 11)!.fields.slice(0, 4)].map((f) => f.key),
  7: ["style.assistant_name", "style.greeting", "style.tone"],
};
export const ALL_FIELDS = BLOCKS.flatMap((b) => b.fields);
export const isFilled = (v: unknown) => v != null && v !== "" && !(typeof v === "object" && !Object.keys(v as object).length);

/** Обязательность поля решает сервер: правила записи нужны только в режимах с записью */
export const isRequired = (key: string, launch: LaunchState | null) =>
  launch ? launch.requiredFields.includes(key) : ALL_FIELDS.find((f) => f.key === key)?.level === "required";

/** Отметка шага — по данным, а не по тому, открывал ли его пользователь. undefined: шаг необязательный */
export function stepDone(n: number, fields: FieldValues, services: number, launch: LaunchState | null): boolean | undefined {
  if (n === 1) return isFilled(fields["company.sphere"]);
  if (STEP_FIELDS[n]) return STEP_FIELDS[n].filter((k) => isRequired(k, launch)).every((k) => isFilled(fields[k]));
  if (n === 5) return services > 0;
  if (!launch) return undefined;
  const step = (key: string) => launch.steps.find((s) => s.key === key)?.done;
  return n === 8 ? step("kb") : n === 9 ? step("number") : n === 10 ? step("moderation") : undefined;
}

/** Продолжаем с первого незавершённого шага; необязательный импорт не задерживает */
export function resumeStep(fields: FieldValues, services: number, launch: LaunchState | null): number {
  for (let n = 1; n < LAST_STEP; n++) if (n !== 9 && stepDone(n, fields, services, launch) === false) return n;
  return LAST_STEP;
}

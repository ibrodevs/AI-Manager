"use client";
import * as React from "react";
import { useMessages } from "next-intl";
import type { BlockDef, FieldDef, MissingField } from "@all/dialog";

/**
 * Подписи анкеты на языке интерфейса. Русские лежат в самой схеме (packages/dialog/src/questionnaire.ts), второй раз их не пишем:
 * в messages/ky.json, раздел questionnaire, — только перевод. Чего в нём нет, то показываем из схемы.
 */
type Texts = Partial<Pick<FieldDef, "label" | "hint" | "example">>;
interface Dictionary { blocks?: Record<string, string>; fields?: Record<string, Record<string, Texts>>; missing?: Record<string, string>; languages?: Record<string, string> }

export function useQuestionnaire() {
  const dict = (useMessages() as { questionnaire?: Dictionary }).questionnaire;
  return React.useMemo(() => {
    const textsOf = (key: string): Texts | undefined => { const [block = "", field = ""] = key.split("."); return dict?.fields?.[block]?.[field]; };
    return {
      blockTitle: (b: Pick<BlockDef, "key" | "title">) => dict?.blocks?.[b.key] ?? b.title,
      field: (f: FieldDef): FieldDef => ({ ...f, ...textsOf(f.key) }),
      /** Незаполненное обязательное: поле анкеты или целая таблица (услуги, частые вопросы) */
      missingLabel: (m: MissingField) => textsOf(m.key)?.label ?? dict?.missing?.[m.key] ?? m.label,
      language: (o: { code: string; label: string }) => dict?.languages?.[o.code] ?? o.label,
    };
  }, [dict]);
}

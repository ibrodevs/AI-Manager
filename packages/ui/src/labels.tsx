"use client";
import * as React from "react";

/** Подписи, которые компоненты ставят сами: их слышит экранный диктор, а часть видна. Приложение передаёт их на языке интерфейса. */
export interface UiLabels {
  close: string; cancel: string; retry: string; remove: string; resize: string;
  columns: string; selectAll: string; selectRow: string; removeFilter: (name: string) => string;
}
const LabelsContext = React.createContext<UiLabels>({
  close: "Закрыть", cancel: "Отмена", retry: "Повторить", remove: "Убрать", resize: "Изменить ширину",
  columns: "Колонки", selectAll: "Выбрать все", selectRow: "Выбрать", removeFilter: (name) => `Убрать фильтр ${name}`,
});
export const UiLabelsProvider = LabelsContext.Provider;
export const useUiLabels = () => React.useContext(LabelsContext);

/** Крестик в метке. Отдельно, потому что сама метка рисуется и на сервере, где контекста нет. */
export function RemoveButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="-mr-1 inline-flex size-4 items-center justify-center rounded-full opacity-60 hover:opacity-100" aria-label={useUiLabels().remove}>×</button>;
}

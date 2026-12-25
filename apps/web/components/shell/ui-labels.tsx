"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { UiLabelsProvider } from "@all/ui";

/** Подписи набора компонентов (закрыть, выбрать все, изменить ширину) на языке интерфейса */
export function UiLabels({ children }: { children: React.ReactNode }) {
  const t = useTranslations("common");
  const labels = React.useMemo(() => ({
    close: t("close"), cancel: t("cancel"), retry: t("retry"), remove: t("remove"), resize: t("resize"),
    columns: t("columns"), selectAll: t("selectAll"), selectRow: t("selectRow"), removeFilter: (name: string) => t("removeFilter", { name }),
  }), [t]);
  return <UiLabelsProvider value={labels}>{children}</UiLabelsProvider>;
}

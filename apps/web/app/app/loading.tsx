"use client";
import { useTranslations } from "next-intl";
import { Skeleton } from "@all/ui";

export default function CabinetLoading() {
  const t = useTranslations("common");
  return (
    <div role="status" aria-label={t("loadingSection")} className="flex min-h-0 flex-1 flex-col" aria-busy="true">
      <div className="flex flex-1 flex-col gap-4 overflow-hidden p-4">
        <Skeleton className="h-[108px] shrink-0 rounded-[var(--radius-panel)]" />
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
          <Skeleton className="min-h-56 rounded-[var(--radius-panel)]" />
          <Skeleton className="min-h-56 rounded-[var(--radius-panel)]" />
        </div>
      </div>
    </div>
  );
}

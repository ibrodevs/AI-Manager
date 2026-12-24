"use client";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Pill, cn, type Tone } from "@all/ui";
import type { LeadStatus } from "@all/types";

export const STATUSES: LeadStatus[] = ["new", "in_progress", "waiting", "won", "lost"];

/** Этап заявки — заливкой: по нему идёт работа. «Без результата» — только контур: внимания уже не требует. */
export const STATUS_LOOK: Record<LeadStatus, { tone: Tone; look: "solid" | "outline" }> = {
  new: { tone: "info", look: "solid" },
  in_progress: { tone: "warning", look: "solid" },
  waiting: { tone: "neutral", look: "solid" },
  won: { tone: "success", look: "solid" },
  lost: { tone: "neutral", look: "outline" },
};

/** menu — статус открывает список этапов: стрелка внутри пилюли берёт её же цвет */
export function LeadStatusPill({ status, menu, className }: { status: LeadStatus; menu?: boolean; className?: string }) {
  const te = useTranslations("enums");
  const label = te(`leadStatus.${status}`);
  return (
    <Pill {...STATUS_LOOK[status]} className={cn(menu && "pr-2", className)}>
      {menu ? <span className="flex items-center gap-1">{label}<ChevronDown className="size-3.5" strokeWidth={2.5} aria-hidden /></span> : label}
    </Pill>
  );
}

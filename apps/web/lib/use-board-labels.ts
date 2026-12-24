"use client";
import { useTranslations } from "next-intl";

/** Общие подписи доски: одинаковы для заявок, чатов и дня в календаре */
export function useBoardLabels() {
  const t = useTranslations("common.board");
  return { empty: t("empty"), drop: t("drop"), more: (count: number) => t("more", { count }), expand: t("expand"), collapse: t("collapse") };
}

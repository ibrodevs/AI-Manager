"use client";
import { useLocale } from "next-intl";
import type { Locale } from "@/i18n/locales";
import { FORMATS } from "./format";

/** Даты и сроки на языке интерфейса. Объект для каждого языка один, его можно класть в зависимости хуков. */
export const useFormat = () => FORMATS[useLocale() as Locale] ?? FORMATS.ru;

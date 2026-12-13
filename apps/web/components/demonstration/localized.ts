import { useTranslations } from "next-intl";
import { useMemo } from "react";
import ru from "@/messages/ru.json";
import { DemoError } from "./contract";

// Only exact, product-owned sample strings have translations. Never overwrite
// edited template content, submitted domains, or a company's own business data.
const seedKeys = new Map(Object.entries(ru.demoWeb.seed).map(([key, value]) => [value, key]));
export function useDemoText() {
  const t = useTranslations("demoWeb");
  return useMemo(() => ({
    t,
    sample: (value: string) => {
      const key = seedKeys.get(value);
      return key ? t("seed." + key) : value;
    },
    roleName: (slug: string) => t("role." + slug),
  }), [t]);
}

export function demoErrorKey(error: unknown, domain = false) {
  if (!(error instanceof DemoError)) return "failure";
  if (error.code === "demo_action_limit") return "limitActions";
  if (error.code === "demo_session_active") return "active";
  if (error.code === "demo_session_unavailable" || error.status === 410) return "expired";
  if (error.code === "invalid_response") return "invalid";
  if (error.code === "missing_result") return "shareFailed";
  if (error.status === 400 && domain) return "domain";
  if (error.status === 409) return "conflict";
  if (error.status === 429) return "limit";
  if (error.status >= 500) return "service";
  if (error.status === 0) return "offline";
  return "failure";
}

"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, Check } from "lucide-react";
import { Menu, MenuContent, MenuTrigger, cn, toast } from "@all/ui";
import { DropdownMenu } from "radix-ui";
import type { AiMode } from "@all/types";
import { requestAiMode } from "@/lib/ai-mode-client";

const DOT: Record<AiMode, string> = { on: "bg-success", leads_only: "bg-warning", all_human: "bg-fg-faint", off: "bg-danger" };
export const AI_MODES: AiMode[] = ["on", "leads_only", "all_human", "off"];

/** Переключатель AI: применяется к новым звонкам ≤ 10 с, пишется в аудит */
export function AiSwitch({ mode, disabled, savedOnly }: { mode: AiMode; disabled?: boolean; savedOnly?: boolean }) {
  const t = useTranslations("ai");
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [current, setCurrent] = React.useState(mode);
  const busy = React.useRef(false);
  const [error, setError] = React.useState<string>();
  React.useEffect(() => setCurrent(mode), [mode]);

  const change = (m: AiMode) => {
    if (m === current || busy.current || disabled) return;
    busy.current = true;
    setError(undefined);
    start(async () => {
      try {
        const r = await requestAiMode(m);
        if (!r) return;
        if (!r.ok) { setError(r.error); toast.error(r.error); return; }
        if (r.data !== m) { setError(t("requestFailed")); toast.error(t("requestFailed")); return; }
        setCurrent(m);
        toast(`${t("label")}: ${t(m)}`, { description: savedOnly ? "Режим сохранён; провайдер не подключён." : t("applied") });
        router.refresh();
      } catch { setError(t("requestFailed")); toast.error(t("requestFailed")); }
      finally { busy.current = false; }
    });
  };

  return (
    <div className="relative">
      <Menu>
      <MenuTrigger disabled={disabled || pending} aria-busy={pending} title={savedOnly ? "Сохранённый режим, не подключение провайдера" : disabled ? "Переключать AI может собственник или админ" : undefined}
        className="inline-flex h-8 items-center gap-2 rounded-full border border-line px-3 text-[13px] hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-60">
        <span className={cn("size-2 rounded-full", savedOnly ? "bg-fg-faint" : DOT[current], !savedOnly && current === "on" && "live-dot")} aria-hidden />
        <span className="text-fg-muted max-sm:hidden">{t("label")}:</span>
        <span className="font-medium">{pending ? t("loading") : t(current)}</span>
        <ChevronDown className="size-3.5 text-fg-faint" />
      </MenuTrigger>
      <MenuContent>
        {AI_MODES.map((m) => (
          <DropdownMenu.Item key={m} onSelect={() => change(m)}
            className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-hover">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOT[m])} />
            <span className="flex-1">
              <span className="block text-[13px]">{t(m)}</span>
              {!savedOnly && <span className="block text-xs text-fg-muted">{t(`${m}Hint`)}</span>}
            </span>
            {m === current && <Check className="mt-1 size-3.5" />}
          </DropdownMenu.Item>
        ))}
      </MenuContent>
      </Menu>
      {error && <span role="alert" className="absolute right-0 top-full z-50 mt-1 w-72 rounded-md border border-line bg-bg p-2 text-xs text-danger shadow-lg">{error}</span>}
    </div>
  );
}

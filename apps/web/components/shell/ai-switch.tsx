"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, Check } from "lucide-react";
import { Menu, MenuContent, MenuTrigger, cn, toast } from "@all/ui";
import { DropdownMenu } from "radix-ui";
import type { AiMode } from "@all/types";
import { requestAiMode } from "@/lib/ai-mode-client";

const DOT: Record<AiMode, string> = { on: "bg-ai-solid", leads_only: "bg-warning-solid", all_human: "bg-neutral-solid", off: "bg-danger-solid" };
const LOOK: Record<AiMode, string> = {
  on: "bg-elevated text-fg", leads_only: "bg-warning-solid text-warning-solid-fg", all_human: "bg-neutral-solid text-neutral-solid-fg", off: "bg-danger-solid text-danger-solid-fg",
};
export const AI_MODES: AiMode[] = ["on", "leads_only", "all_human", "off"];

/**
 * Переключатель AI: применяется к новым звонкам ≤ 10 с, пишется в аудит.
 * Радужная рамка — на линии идёт разговор, который ведёт AI; без звонка рамка серая.
 */
export function AiSwitch({ mode, disabled, lines }: { mode: AiMode; disabled?: boolean; lines: { busy: number; total: number } }) {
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
        toast(`${t("label")}: ${t(m)}`, { description: t("applied") });
        router.refresh();
      } catch { setError(t("requestFailed")); toast.error(t("requestFailed")); }
      finally { busy.current = false; }
    });
  };

  const answering = current === "on" || current === "leads_only";
  return (
    <div className="relative shrink-0">
      <Menu>
      <MenuTrigger disabled={disabled || pending} aria-busy={pending} aria-label={`${t("label")}: ${t(current)}`} title={disabled ? "Переключать AI может собственник или админ" : undefined}
        className={cn("inline-flex rounded-full p-0.5 disabled:cursor-not-allowed", answering && lines.busy > 0 ? "live-ring" : current === "on" ? "bg-line" : LOOK[current])}>
        <span className={cn("inline-flex h-[30px] items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] max-md:h-9", LOOK[current])}>
          <span className="font-semibold">{pending ? t("loading") : t(`short.${current}`)}</span>
          {answering && lines.total > 0 && <span className={cn("tabular-nums max-xl:hidden", current === "on" && "text-fg-muted")}>{t("lines", lines)}</span>}
          <ChevronDown className="size-3.5 opacity-70 max-sm:hidden" strokeWidth={2.25} aria-hidden />
        </span>
      </MenuTrigger>
      <MenuContent>
        {AI_MODES.map((m) => (
          <DropdownMenu.Item key={m} onSelect={() => change(m)}
            className="flex cursor-pointer items-start gap-2.5 rounded-[8px] px-2.5 py-2 outline-none data-[highlighted]:bg-hover">
            <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", DOT[m])} />
            <span className="flex-1">
              <span className="block text-[13px] font-semibold">{t(m)}</span>
              <span className="block text-xs text-fg-muted">{t(`${m}Hint`)}</span>
            </span>
            {m === current && <Check className="mt-0.5 size-4" />}
          </DropdownMenu.Item>
        ))}
      </MenuContent>
      </Menu>
      {error && <span role="alert" className="absolute right-0 top-full z-50 mt-1.5 w-72 rounded-[var(--radius-card)] bg-elevated p-3 text-xs text-danger shadow-[var(--shadow-pop)]">{error}</span>}
    </div>
  );
}

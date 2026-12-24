import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Lock } from "lucide-react";
import { buttonClass } from "@all/ui";

/** Заглушка раздела, который в Hackathon MVP не подключён к базе: без фальшивых данных и кнопок */
export async function MvpDisabled() {
  const t = await getTranslations("mvp");
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-6" data-testid="mvp-disabled">
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <Lock className="size-6 text-fg-muted" aria-hidden />
        <h2 className="font-display text-[17px] font-bold leading-6 tracking-[-0.03em]">{t("disabledTitle")}</h2>
        <p className="text-[13px] leading-5 text-fg-muted">{t("disabledText")}</p>
        <p className="text-xs text-fg-muted">{t("disabledAvailable")}</p>
        <Link href="/app" className={buttonClass()}>{t("toOverview")}</Link>
      </div>
    </div>
  );
}

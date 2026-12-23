import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { btnPrimary } from "@/components/landing/landing-chrome";

/** Пока платформа не утвердила каталог тарифов, цены называет менеджер */
export async function PricesOnRequest() {
  const t = await getTranslations("pricing");
  return (
    <div className="mx-auto mt-10 flex max-w-[560px] flex-col items-center gap-6 text-center" data-testid="prices-on-request">
      <p className="text-[16px] text-fg-secondary">{t("onRequest")}</p>
      <Link href="/signup" className={btnPrimary}>{t("connect")}</Link>
    </div>
  );
}

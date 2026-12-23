import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LandingShell } from "@/components/landing/landing-chrome";

const DOCS: Record<string, { title: string; body: string[] }> = {
  offer: { title: "Публичная оферта", body: ["Настоящая оферта определяет условия оказания услуг платформы ALL-менеджер.", "Тарифы, лимиты и порядок оплаты указаны на странице «Тарифы». Текст подлежит юридической вычитке до запуска продаж."] },
  privacy: { title: "Политика обработки персональных данных", body: ["Мы обрабатываем данные звонящих по поручению компаний-клиентов: аудио, расшифровки, телефон.", "Данные не используются для обучения AI без явного согласия. Удаление — по запросу через компанию или поддержку."] },
  demoTerms: { title: "Условия демо-линии", body: ["Демо-звонок записывается. Длительность до 15 минут, не более 5 звонков с номера в сутки.", "SMS со ссылкой на результат отправляется только с вашего согласия."] },
  dpa: { title: "Соглашение об обработке данных (DPA)", body: ["Определяет роли сторон: компания — оператор, ALL-менеджер — обработчик.", "Хранение — в приватном хранилище, доступ по подписанным ссылкам на 15 минут."] },
};

export default async function Legal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS[slug];
  if (!doc) notFound();
  const t = await getTranslations("landing");
  return (
    <LandingShell>
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-x-12 gap-y-14 px-4 pb-20 pt-14 sm:px-6 sm:pb-[120px] sm:pt-20 lg:grid-cols-[220px_1fr]">
        <main className="max-w-[720px] lg:col-start-2 lg:row-start-1">
          <h1 className="font-display text-balance text-[32px] font-semibold leading-[1.15] tracking-[-0.01em] sm:text-[40px] sm:leading-[1.1]">{doc.title}</h1>
          {doc.body.map((p) => <p key={p} className="mt-5 text-[16px] leading-[1.6] text-fg-secondary">{p}</p>)}
        </main>
        <nav aria-label={t("footerCols.docs")} className="border-t border-line pt-6 lg:col-start-1 lg:row-start-1 lg:border-0 lg:pt-2">
          <p className="text-[14px] text-fg-faint">{t("footerCols.docs")}</p>
          <ul className="mt-3 flex flex-col gap-1 text-[15px]">
            {(["offer", "privacy", "demoTerms", "dpa"] as const).map((k) => (
              <li key={k}><Link href={`/legal/${k}`} aria-current={k === slug ? "page" : undefined} className="-mx-3 flex min-h-10 items-center rounded-[10px] px-3 text-fg-secondary hover:bg-hover aria-[current=page]:bg-subtle aria-[current=page]:text-fg">{t(`legal.${k}`)}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
    </LandingShell>
  );
}

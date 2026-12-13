import { IntakeSection, MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

const intro = "Попробуйте интерактивное демо на вымышленных данных или оставьте запрос в отдел продаж. Голосовое AI-демо не подключено.";
export const metadata = publicMetadata("Демонстрация", intro, "/demo");

export default function Demo() {
  return <MarketingPage title="Демонстрация ALL-менеджера" intro={intro}>
    <div className="mt-8"><PublicLink href="/demo/web">Открыть интерактивное веб-демо</PublicLink></div>
    <section aria-labelledby="voice-title" className="mt-8 max-w-xl rounded-xl border border-white/20 p-5">
      <h2 id="voice-title" className="text-xl font-semibold">Голосовое демо</h2>
      <p id="voice-notice" className="my-3 text-white/80">Функция недоступна. Микрофон не запрашивается, вызов не начнётся.</p>
      <button type="button" disabled aria-describedby="voice-notice" className="min-h-11 rounded-full border border-white/25 px-4 text-white/75">Начать голосовое демо</button>
    </section>
    {process.env.MARKETING_APPROVED_RECORDINGS === "1" && <div className="mt-5"><PublicLink href="/demo/examples">Предварительно записанные примеры</PublicLink></div>}
    <IntakeSection source="demo" />
  </MarketingPage>;
}

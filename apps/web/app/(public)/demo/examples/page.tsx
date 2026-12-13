import { notFound } from "next/navigation";
import { MarketingPage, publicMetadata } from "@/components/public/marketing-page";
import { DemoRecording } from "@/components/public/demo-widgets";
import { DEMO_RECORDINGS } from "@/lib/demo-recordings";

const title = "Предварительно записанные примеры";
const intro = "Учебные записи условных сценариев. Это не разговоры с реальными клиентами и не голосовое демо в реальном времени. Никакие данные не записываются в CRM.";
export const dynamic = "force-dynamic";
export const metadata = publicMetadata(title, intro, "/demo/examples", false);

export default async function ExamplesPage() {
  if (process.env.MARKETING_APPROVED_RECORDINGS !== "1") notFound();
  return <MarketingPage title={title} intro={intro}>
    <div className="mt-8 grid gap-5 md:grid-cols-2">
      {DEMO_RECORDINGS.map((recording) => <DemoRecording key={recording.id} recording={recording} />)}
    </div>
  </MarketingPage>;
}

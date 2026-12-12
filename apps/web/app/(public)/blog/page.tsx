import { MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

const intro = "Утверждённые статьи и кейсы клиентов пока не опубликованы. Типовые сценарии описаны отдельно и не являются историями клиентов.";
export const metadata = publicMetadata("Блог и кейсы", intro, "/blog", false);

export default function Blog() {
  return <MarketingPage title="Блог и кейсы" intro={intro}><div className="mt-7"><PublicLink href="/industries">Типовые сценарии</PublicLink></div></MarketingPage>;
}

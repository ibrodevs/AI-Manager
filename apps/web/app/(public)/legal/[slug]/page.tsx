import { notFound } from "next/navigation";
import { MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";
import { LEGAL_PAGES } from "@/components/public/site-chrome";

const intro = "Текст не опубликован: требуется утверждение заказчика. Эта страница не является действующим юридическим документом.";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const doc = LEGAL_PAGES.find(([key]) => key === slug);
  if (!doc) notFound();
  return publicMetadata(doc[1], intro, `/legal/${slug}`, false);
}

export default async function Legal({ params }: Props) {
  const { slug } = await params;
  const doc = LEGAL_PAGES.find(([key]) => key === slug);
  if (!doc) notFound();
  return <MarketingPage title={doc[1]} intro={intro}><div className="mt-7"><PublicLink href="/contacts">Контакты</PublicLink></div></MarketingPage>;
}

import { DemoResult } from "@/components/demonstration/result";
import { MarketingPage } from "@/components/public/marketing-page";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Результат веб-демо",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};
export default function Page() {
  return <MarketingPage title="Результат веб-демо"><DemoResult /></MarketingPage>;
}

import { notFound } from "next/navigation";

export const metadata = { title: "Результат демо", robots: { index: false, follow: false } };

export default function DemoResult() {
  // The consent-bound demo service of §23 has not been released.
  notFound();
}

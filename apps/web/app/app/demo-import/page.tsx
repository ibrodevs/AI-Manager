import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getCompany } from "@/lib/data/repo";
import { isDjango } from "@/lib/env";
import { DemoTransfer } from "@/components/demonstration/transfer";

export const metadata = { title: "Перенос веб-демо", robots: { index: false, follow: false } };
export default async function Page() {
  const session = await requireSession();
  if (!isDjango || session.member.role !== "owner") notFound();
  return <DemoTransfer company={(await getCompany(session)).name} />;
}

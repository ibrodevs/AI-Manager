import { notFound } from "next/navigation";
import { currentControl } from "@/lib/platform-management";
import { PlatformPolicyDraft } from "@/components/platform5/platform-policy-draft";

export const metadata = { title: "Черновики политик" };

export default async function Page() {
  const current = await currentControl();
  if (!current?.roles.includes("platform_owner")) notFound();
  return <PlatformPolicyDraft />;
}

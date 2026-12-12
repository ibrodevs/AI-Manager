import { notFound } from "next/navigation";
import { ControlWorkspace } from "@/components/platform5/control-workspace";
import { currentControl } from "@/lib/platform-management";

export default async function Page() {
  const current = await currentControl();
  if (!current) notFound();
  return <ControlWorkspace current={current} />;
}

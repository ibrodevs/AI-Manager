import { notFound } from "next/navigation";
import { currentControl } from "@/lib/platform-management";
import { DemoAdmin } from "@/components/demonstration/admin";

export const metadata = { title: "Управление веб-демо" };
export default async function Page() {
  // Navigation checks avoid disclosing this interface to an unrelated role.
  // Django authorizes every read and mutation; UI hiding is not authorization.
  if (!(await currentControl())?.roles.includes("platform_owner")) notFound();
  return <DemoAdmin />;
}

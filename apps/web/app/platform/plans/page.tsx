import { notFound } from "next/navigation";
import { currentControl } from "@/lib/platform-management";
import { PlatformPlans } from "@/components/platform5/platform-plans";

export const metadata={title:"Управление тарифами"};
export default async function Page(){
  const user=await currentControl();
  if (!user?.roles.includes("platform_owner")) notFound();
  return <PlatformPlans/>;
}

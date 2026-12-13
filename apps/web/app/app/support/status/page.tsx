import { requireSession } from "@/lib/auth";
import { supportFetch } from "@/lib/support";
import type { SupportHealth } from "@/lib/support-types";
import { SupportStatusView } from "@/components/platform5/support-view";

export const metadata={title:"Состояние сервисов"};
export default async function Page(){
  await requireSession();
  const data=await supportFetch<SupportHealth>("status/","client");
  return <SupportStatusView data={data}/>;
}

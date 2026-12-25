import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { can } from "@/lib/permissions";
import { getUsage, getCurrentPlan, getPlans, getInvoices } from "@/lib/data/repo";
import { BillingView } from "@/components/billing/billing-view";
import { tabTitle } from "@/lib/tab-title";

export const generateMetadata = tabTitle("nav.billing");

export default async function BillingPage() {
  const s = await requireSession();
  if (isDisabledInMvp("billing")) return <MvpDisabled />;
  if (!can(s.member.role, "view_billing")) redirect("/app");
  const [usage, plan, plans, invoices] = await Promise.all([getUsage(s), getCurrentPlan(s), getPlans(s), getInvoices(s)]);
  return <BillingView usage={usage} plan={plan} plans={plans} invoices={invoices} canManage={s.member.role === "owner"} />;
}

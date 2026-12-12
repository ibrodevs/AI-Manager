import { redirect } from "next/navigation";
import { djangoFetch } from "@/lib/django";
import { isDjango } from "@/lib/env";
import { TenantPlan } from "@/components/platform5/tenant-plan";
import type { Assignment } from "@/components/platform5/plan-types";
import { requireSession } from "@/lib/auth";
import { isDisabledInMvp } from "@/lib/data/repo";
import { MvpDisabled } from "@/components/mvp/mvp-disabled";
import { can } from "@/lib/permissions";
import { getUsage, getCurrentPlan, getPlans, getInvoices } from "@/lib/data/repo";
import { BillingView } from "@/components/billing/billing-view";

export const metadata = { title: "Тариф и счета" };

export default async function BillingPage() {
  const s = await requireSession();
  if (isDisabledInMvp("billing")) return <MvpDisabled />;
  if (!can(s.member.role, "view_billing")) redirect("/app");
  if (isDjango) {
    const entitlement=await djangoFetch<Assignment>("/platform-management/plans/current/",{companyId:s.companyId});
    return <TenantPlan data={entitlement}/>;
  }
  const [usage, plan, plans, invoices] = await Promise.all([getUsage(s), getCurrentPlan(s), getPlans(s), getInvoices(s)]);
  return <BillingView usage={usage} plan={plan} plans={plans} invoices={invoices} canManage={s.member.role === "owner"} />;
}

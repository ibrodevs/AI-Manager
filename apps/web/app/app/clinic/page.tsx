import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { isDjango } from "@/lib/env";
import { djangoFetch, DjangoError } from "@/lib/django";
import { ClinicManager } from "@/components/clinic/clinic-manager";
import type { ClinicView } from "@/lib/clinic-types";

export const metadata = { title: "Поликлиника" };

export default async function ClinicPage() {
  if (!isDjango) notFound();
  const session = await requireSession();
  if (session.member.role !== "owner" && session.member.role !== "admin") redirect("/app");
  let view;
  try {
    view = await djangoFetch<ClinicView>("/business/clinic/overview/", { companyId: session.companyId });
  } catch (error) {
    if (error instanceof DjangoError && error.status === 404) notFound();
    throw error;
  }
  return <ClinicManager view={view} company={session.companyId} />;
}

import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { DjangoError } from "@/lib/django";
import { isDjango } from "@/lib/env";
import { getOrgCompanies } from "@/lib/organization";
import { CompanyDirectory } from "@/components/organization/company-manager";

export const metadata = { title: "Мои компании" };

export default async function Workspaces({ searchParams }: { searchParams: Promise<{ search?: string; offset?: string }> }) {
  if (!isDjango) notFound();
  const query = await searchParams;
  const search = typeof query.search === "string" ? query.search : "";
  const n = Number(query.offset);
  const offset = Number.isSafeInteger(n) && n > 0 ? Math.min(n, 1_000_000) : 0;
  let companies;
  try { companies = await getOrgCompanies(search, offset); }
  catch (error) {
    if (error instanceof DjangoError && (error.status === 401 || error.status === 403)) redirect("/login");
    throw error;
  }
  const jar = await cookies();
  return <main className="mx-auto min-h-dvh w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-2xl font-medium">Мои компании</h1>
      <Link href="/account" className="text-sm underline">Мой аккаунт</Link>
    </header>
    <CompanyDirectory page={companies} currentId={jar.get("company")?.value} search={search} offset={offset} />
  </main>;
}

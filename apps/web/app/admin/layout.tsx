import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { AdminNav } from "@/components/admin/admin-nav";

/**
 * Суперадминка платформы. В Hackathon MVP (supabase) не подключена к базе — маршрут закрыт (404) для всех.
 * В mock-режиме открыта только при локальной разработке.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (env.DATA_SOURCE !== "mock") notFound();
  const t = await getTranslations("admin");
  return (
    <div className="flex h-dvh overflow-hidden bg-app">
      <aside className="flex w-52 shrink-0 flex-col border-r border-line bg-subtle max-md:hidden">
        <Link href="/admin" className="flex h-[52px] items-center gap-2.5 px-3.5 text-[13px] font-semibold">
          <span className="flex size-[26px] items-center justify-center rounded-[8px] bg-ai-solid font-display text-sm font-extrabold leading-none text-ai-solid-fg">A</span>{t("title")}
        </Link>
        <AdminNav />
        {env.DATA_SOURCE === "mock" && <p className="border-t border-line p-3 text-xs text-fg-muted">Демо-режим: доступ открыт для проверки. В проде — только platform_role.</p>}
      </aside>
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  );
}

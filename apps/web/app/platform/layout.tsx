import Link from "next/link";
import { notFound } from "next/navigation";
import { currentControl } from "@/lib/platform-management";
import { roleLabels } from "@/components/platform5/control-types";

export const metadata = { title: "Управление платформой" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const current = await currentControl();
  if (!current) notFound();
  const links = [
    ["sales.requests", "/platform/requests", "Заявки"],
    ["moderation.review", "/platform/moderation", "Модерация"],
    ["support.queue", "/platform/support", "Поддержка"],
    ["plans.manage", "/platform/plans", "Тарифы"],
  ] as const;
  return <main className="mx-auto max-w-[1120px] space-y-6 p-4 sm:p-8">
    <header className="space-y-3 border-b border-line pb-5">
      <Link className="text-sm underline" href="/account">Личный аккаунт</Link>
      <p className="text-xs uppercase tracking-widest">Внутренняя консоль</p>
      <p className="text-sm text-fg-muted">{current.roles.map(role => roleLabels[role] ?? role).join(", ")}. Нет доступа от имени клиента.</p>
      <nav className="flex flex-wrap gap-4 text-sm underline" aria-label="Внутренняя навигация">
        <Link href="/platform">Обзор</Link><Link href="/platform/access">Компании и доступ</Link>
        {current.roles.includes("platform_owner") && <>
          <Link href="/platform/demo">Веб-демо</Link>
          <Link href="/platform/policy-drafts">Черновики политик</Link>
        </>}
        {links.filter(([capability]) => current.capabilities.includes(capability)).map(([, href, label]) => <Link key={href} href={href}>{label}</Link>)}
      </nav>
    </header>
    {children}
  </main>;
}

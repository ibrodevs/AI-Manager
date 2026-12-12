import Link from "next/link";

/** Две колонки на больших экранах; на мобильном только форма. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-app md:grid-cols-[1fr_1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <Link href="/" className="flex items-center gap-2 text-[13px] font-medium">
          <span className="flex size-6 items-center justify-center rounded-[6px] bg-accent font-display text-[11px] font-semibold text-accent-fg">A</span>
          ALL-менеджер
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[360px]">{children}</div>
        </div>
      </div>
      <aside className="hero-horizon relative hidden flex-col justify-end overflow-hidden p-10 md:flex">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_30%,rgba(255,255,255,0.12),transparent)]" />
        <div className="relative max-w-md rounded-[24px] bg-black/25 p-7 backdrop-blur-sm">
          <p className="mt-3 text-[15px] leading-6 text-white/85">Клиенты, заявки, записи и команда в одном рабочем кабинете.</p>
        </div>
      </aside>
    </div>
  );
}

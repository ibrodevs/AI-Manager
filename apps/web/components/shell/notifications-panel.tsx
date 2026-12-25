"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Sheet, Button, EmptyState, cn } from "@all/ui";
import type { AppNotification } from "@all/types";
import { markNotificationsRead } from "@/lib/actions";
import { useFormat } from "@/lib/use-format";

const GROUP: Record<AppNotification["kind"], "leads" | "calls" | "system"> = {
  lead_new: "leads", lead_urgent: "leads", complaint: "leads", chat_takeover: "leads",
  call_missed: "calls", limit_80: "system", limit_100: "system", integration_error: "system", payment_due: "system", kb_published: "system",
};

export function NotificationsPanel({ open, onOpenChange, items, onRead }: { open: boolean; onOpenChange: (v: boolean) => void; items: AppNotification[]; onRead: (ids?: string[]) => void }) {
  const t = useTranslations("notifications");
  const { relativeTime } = useFormat();
  const groups = (["leads", "calls", "system"] as const).map((g) => ({ g, list: items.filter((n) => GROUP[n.kind] === g) })).filter((x) => x.list.length);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("title")} width={400}
      footer={<Button size="sm" onClick={async () => { await markNotificationsRead(); onRead(); }}>{t("readAll")}</Button>}>
      {items.length === 0 ? <EmptyState title={t("empty")} /> : (
        <div className="-mx-5 -my-4 pb-2">
          {groups.map(({ g, list }) => (
            <section key={g}>
              <h3 className="sticky -top-4 bg-elevated px-5 pb-1 pt-4 text-xs font-semibold text-fg-muted">{t(`groups.${g}`)}</h3>
              <ul>
                {list.map((n) => (
                  <li key={n.id}>
                    <Link href={n.href ?? "#"} onClick={() => { void markNotificationsRead([n.id]); onRead([n.id]); onOpenChange(false); }}
                      className="flex gap-2.5 px-5 py-2.5 hover:bg-hover">
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : n.kind === "complaint" || n.kind === "lead_urgent" ? "bg-danger-solid" : "bg-info-solid")} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-[13px] leading-5", n.readAt ? "text-fg-secondary" : "font-semibold")}>{n.title}</span>
                        {n.body && <span className="block truncate text-xs text-fg-muted">{n.body}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-fg-muted">{relativeTime(n.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}

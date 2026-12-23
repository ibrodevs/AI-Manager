"use client";
import * as React from "react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { Menu, X } from "lucide-react";

export function MobileMenu({ label, links }: { label: string; links: { href: string; label: string }[] }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label={label} className="inline-flex size-10 items-center justify-center rounded-[10px] border border-line hover:bg-hover md:hidden">
        {open ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} collisionPadding={16} className="landing z-50 w-[min(280px,calc(100vw-32px))] rounded-[12px] border border-line p-2 shadow-[var(--shadow-raised)] md:hidden">
          <nav aria-label={label} className="flex flex-col">
            {links.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex h-11 items-center rounded-[10px] px-3 text-[15px] hover:bg-hover">{l.label}</Link>)}
          </nav>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

/** Скрытие запоминается в cookie, чтобы сервер сразу отдавал страницу без полосы. */
export function PromoBanner({ text, link, close }: { text: string; link: string; close: string }) {
  const [open, setOpen] = React.useState(true);
  if (!open) return null;
  return (
    <div className="relative flex min-h-12 items-center justify-center bg-[#101113] px-12 py-2 text-center text-[14px] text-white">
      <p>{text} <Link href="/signup" className="ml-1 inline-flex items-center gap-1 whitespace-nowrap underline-offset-4 hover:underline">{link}<ArrowRight className="size-3.5" aria-hidden /></Link></p>
      <button type="button" aria-label={close} onClick={() => { document.cookie = "landing_promo=off; path=/; max-age=2592000; samesite=lax"; setOpen(false); }}
        className="absolute right-3 inline-flex size-8 items-center justify-center rounded-[10px] text-[#b5bdc9] hover:bg-[#2e3238] hover:text-white"><X className="size-4" aria-hidden /></button>
    </div>
  );
}

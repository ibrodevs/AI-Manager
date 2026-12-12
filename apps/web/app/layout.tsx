import type { Metadata, Viewport } from "next";
// Lockfile-pinned self-hosted fonts; builds and renders need no Google request.
import "@fontsource-variable/inter";
import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Toaster, TooltipProvider } from "@all/ui";
import { env, isSupabase } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ALL-менеджер", template: "%s · ALL-менеджер" },
  description: "ALL-менеджер для клиентов, заявок, записей и команды.",
  metadataBase: new URL(env.APP_URL),
  ...(env.DEMO_ENVIRONMENT === "1" ? { robots: { index: false, follow: false } } : {}),
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0a0a0a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang={locale} data-rt={isSupabase ? "off" : "sse"} data-theme={theme === "light" || theme === "dark" ? theme : "dark"}>
      <body>
        <NextIntlClientProvider>
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

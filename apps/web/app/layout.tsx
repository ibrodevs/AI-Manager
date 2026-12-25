import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Onest } from "next/font/google";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Toaster, TooltipProvider } from "@all/ui";
import { UiLabels } from "@/components/shell/ui-labels";
import { isSupabase } from "@/lib/env";
import "./globals.css";

// Во всех трёх шрифтах есть русские и кыргызские буквы (Ң, Ү, Ө): в Plus Jakarta Sans и Sometype Mono из docs/design.md кириллицы нет.
// subsets — только предзагрузка; cyrillic-ext с кыргызскими буквами браузер берёт сам, когда они появляются в тексте.
const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", weight: ["400", "500", "600", "700"] });
const onest = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-onest", weight: ["700", "800"] });
const mono = IBM_Plex_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-plex-mono", weight: ["500"] });

/** Тема кабинета: светлая по умолчанию, тёмная — если человек выбрал её в меню профиля */
const readTheme = async () => ((await cookies()).get("theme")?.value === "dark" ? "dark" : "light");

export const metadata: Metadata = {
  title: { default: "ALL-менеджер", template: "%s · ALL-менеджер" },
  description: "AI-администратор, который отвечает на звонки как живой человек",
};
export async function generateViewport(): Promise<Viewport> {
  return { width: "device-width", initialScale: 1, themeColor: (await readTheme()) === "dark" ? "#101114" : "#ffffff" };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const theme = await readTheme();
  return (
    <html lang={locale} data-rt={isSupabase ? "off" : "sse"} data-theme={theme} className={`${inter.variable} ${onest.variable} ${mono.variable}`}>
      <body>
        <NextIntlClientProvider>
          <UiLabels>
            <TooltipProvider>
              {children}
              <Toaster />
            </TooltipProvider>
          </UiLabels>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

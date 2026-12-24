import { Geist } from "next/font/google";

/** Заголовки тёмных публичных страниц /try и /demo; кабинет использует Onest (app/layout.tsx) */
export const geist = Geist({ subsets: ["latin", "cyrillic"], variable: "--font-geist", weight: ["400", "500", "600"] });

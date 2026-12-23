import { Inter, Source_Serif_4 } from "next/font/google";

// Ось opsz даёт начертание Inter Display в заголовках; Source Serif 4 — открытая замена Tiempos Text с кириллицей
export const display = Inter({ subsets: ["latin", "cyrillic"], axes: ["opsz"], variable: "--font-inter-display" });
export const serif = Source_Serif_4({ subsets: ["latin", "cyrillic"], weight: "400", variable: "--font-serif-quote" });

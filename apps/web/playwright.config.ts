import { defineConfig } from "@playwright/test";

// E2E_MODE=supabase — сценарии Hackathon MVP против настоящего Supabase (e2e/mvp.spec.ts);
// по умолчанию — mock-режим для локальной разработки без базы.
const django = process.env.E2E_MODE === "django";
const supabase = process.env.E2E_MODE === "supabase";

export default defineConfig({
  testDir: "./e2e",
  testMatch: django ? ["django.spec.ts", "stage2-*.spec.ts", "stage3-*.spec.ts", "stage4-*.spec.ts"] : supabase ? ["mvp.spec.ts", "audio.spec.ts", "voice-phone.spec.ts"] : ["cabinet.spec.ts", "phase1b.spec.ts", "audio.spec.ts"],
  timeout: 60_000,
  // This serial suite enrolls TOTP once in a persistent database; retrying the
  // entire suite cannot re-display the one-time enrollment secret.
  retries: process.env.CI && !django ? 1 : 0,
  // В CI ошибки попадают в аннотации GitHub (видны без доступа к логам)
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: process.env.E2E_URL ?? "http://localhost:3000", viewport: { width: 1440, height: 900 }, trace: django ? "off" : "retain-on-failure", launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined } },
  webServer: process.env.E2E_URL ? undefined : supabase
    ? { command: "pnpm start", port: 3000, reuseExistingServer: true, timeout: 120_000 }
    : { command: "pnpm dev", port: 3000, reuseExistingServer: true, env: { DATA_SOURCE: "mock", MOCK_SIMULATOR: "off" } },
});

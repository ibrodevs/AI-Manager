import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";

function authenticator(seed: string, interval: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  if (!/^[A-Z2-7]{16,}$/.test(seed)) throw new Error("Invalid synthetic authenticator configuration");
  const bits = [...seed].map(c => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) || []).map(s => parseInt(s, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(interval));
  const digest = createHmac("sha1", key).update(counter).digest();
  return ((digest.readUInt32BE(digest[19]! & 15) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env.E2E_S6_BROWSER !== "1", "Requires explicit Stage 6 synthetic-tenant browser opt-in.");

test("owner sees the verified synthetic gateway status without any browser write affordance", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  if (!baseURL || !process.env.E2E_S6_ALLOWED_ORIGIN || new URL(baseURL).origin !== new URL(process.env.E2E_S6_ALLOWED_ORIGIN).origin) {
    throw new Error("An explicit isolated Stage 6 browser origin is required.");
  }
  const target = new URL(baseURL);
  if (["all-manager.vercel.app", "aimanagerbackend.pythonanywhere.com"].includes(target.hostname)
      || (target.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname))) {
    throw new Error("Production or a non-HTTPS remote origin is not an allowed Stage 6 browser target.");
  }
  const email = process.env.E2E_S6_OWNER_EMAIL;
  const password = process.env.E2E_S6_OWNER_PASSWORD;
  const seed = process.env.E2E_S6_OWNER_TOTP;
  if (email !== "s6.gateway.owner@example.invalid" || !password || !seed) throw new Error("Reserved synthetic owner access is required.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/assistant/gateway");
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Шлюз ассистента" })).toHaveCount(0);

  const submit = page.getByRole("button", { name: "Войти", exact: true });
  await expect(async () => {
    await page.getByLabel("Email", { exact: true }).fill("");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Пароль", { exact: true }).fill("");
    await page.getByLabel("Пароль", { exact: true }).fill(password);
    await expect(submit).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await submit.click();
  const otp = page.getByLabel("Код из приложения аутентификации");
  await expect(otp).toBeVisible({ timeout: 20_000 });
  const remaining = 30_000 - Date.now() % 30_000;
  if (remaining < 7000) await new Promise((resolve) => setTimeout(resolve, remaining + 400));
  await otp.fill(authenticator(seed, Math.floor(Date.now() / 30_000)));
  await submit.click();
  await expect(page).toHaveURL(/\/(?:app(?:\/[^?]*)?|workspaces|onboarding(?:\/\d+)?)(?:\?.*)?$/, { timeout: 30_000 });

  await page.goto("/app/assistant");
  await expect(page.getByText("AI не подключён", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Шлюз ассистента", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/assistant\/gateway$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Шлюз ассистента" })).toBeVisible();
  await expect(page.getByText("AI не подключён", { exact: true })).toBeVisible();
  await expect(page.getByText("Версия сохранённых настроек", { exact: true })).toBeVisible();
  await expect(page.getByText("Опубликованная версия базы знаний", { exact: true })).toBeVisible();
  if (process.env.E2E_S6_EXPECT_SYNTHETIC === "1") {
    const label = (name: string) => page.getByText(name, { exact: true }).locator("..").locator("dd");
    await expect(label("Версия сохранённых настроек")).toHaveText(process.env.E2E_S6_EXPECT_CONFIG_VERSION ?? "1");
    await expect(label("Опубликованная версия базы знаний")).toHaveText(process.env.E2E_S6_EXPECT_KNOWLEDGE_VERSION ?? "1");
  }
  await expect(page.getByText(process.env.E2E_S6_EXPECT_SYNTHETIC === "1" ? "Разрешён только в изолированном режиме" : "Не разрешён для этой компании", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /(?:запустить|вызвать|выполнить|тестовый звонок)/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  if (process.env.E2E_S6_EXPECT_HISTORY === "1") {
    await page.reload();
    const history = page.getByRole("region", { name: "Последние операции шлюза" });
    const finished = history.getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: "finish_conversation", exact: true }) }).first();
    await expect(finished).toBeVisible({ timeout: 20_000 });
    const timeline = finished.locator("p").filter({ hasText: "Цепочка:" }).locator("code");
    const expectedTimeline = process.env.E2E_S6_EXPECT_TIMELINE;
    if (expectedTimeline) await expect(timeline).toHaveText(expectedTimeline);
    if (process.env.E2E_S6_EXPECT_EVENTS === "1") {
      await expect(timeline).toHaveText(/^[0-9a-f-]{36}$/i);
      const correlation = (await timeline.textContent())!;
      const events = page.getByRole("region", { name: "Последние события шлюза" });
      const ended = events.getByRole("listitem")
        .filter({ has: page.getByRole("heading", { name: "conversation.ended", exact: true }) })
        .filter({ hasText: correlation }).first();
      await expect(ended).toBeVisible();
    }
  }
});

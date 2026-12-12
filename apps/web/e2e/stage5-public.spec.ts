import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { stage5SignIn } from "./stage5-fixture";

test("public demo intake persists campaign and stays restricted to confirmed sales staff", async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000);
  const tag = `synthetic-${randomUUID().slice(0, 8)}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?utm_source=synthetic&utm_medium=e2e&utm_campaign=${tag}`);
  await page.getByRole("link", { name: "Запросить демонстрацию" }).click();
  await expect(page).toHaveURL(/\/demo(?:\?.*)?$/, { timeout: 45_000 });
  await expect(page.getByRole("heading", { name: "Демонстрация ALL-менеджера" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Начать голосовое демо" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Имя", exact: true }).fill(tag);
  await page.getByRole("textbox", { name: "Email для ответа" }).fill(`${tag}@example.invalid`);
  await page.getByRole("checkbox", { name: "Согласен на обработку" }).check();
  await page.getByRole("button", { name: "Отправить запрос" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Запрос сохранён" })).toBeVisible({ timeout: 20_000 });

  const deniedContext = await browser.newContext({ baseURL });
  const deniedPage = await deniedContext.newPage();
  await deniedPage.goto("/platform/requests");
  await expect(deniedPage.getByText(tag, { exact: true })).toHaveCount(0);
  await stage5SignIn(deniedPage, "PUBLIC_DENIED", { returnTo: "/platform" });
  await deniedPage.goto("/platform/requests");
  await expect(deniedPage.getByRole("heading", { name: "Публичные запросы" })).toHaveCount(0);
  await expect(deniedPage.getByText(tag, { exact: true })).toHaveCount(0);
  await deniedContext.close();

  await stage5SignIn(page, "PUBLIC", { returnTo: "/platform/requests" });
  await page.reload();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: tag, exact: true }) });
  await expect(row.getByText(`${tag}@example.invalid`, { exact: true })).toBeVisible();
  await expect(row.getByText("utm_campaign", { exact: true })).toBeVisible();
  await expect(row.getByText(tag, { exact: true }).last()).toBeVisible();
  await expect(row.getByText("Источник формы", { exact: true })).toBeVisible();
  await expect(row.getByText("Демо", { exact: true })).toBeVisible();
});

test("public navigation, pending content, legal and pricing have truthful mobile states", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const paths = ["/", "/features", "/industries", "/pricing", "/demo", "/try", "/security", "/faq", "/contacts", "/blog",
    "/legal/privacy", "/legal/offer", "/legal/demoTerms", "/legal/dpa", "/register", "/login", "/reset"];
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(1);
  }
  await page.goto("/demo");
  await expect(page.getByRole("textbox", { name: "Email для ответа" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Согласен на обработку" })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Начать голосовое демо" })).toBeDisabled();
  const robots = await page.request.get("/robots.txt");
  const sitemap = await page.request.get("/sitemap.xml");
  if (process.env.DEMO_ENVIRONMENT === "1") {
    expect(await robots.text()).toMatch(/Disallow: \/(?:$|\r?\n)/);
    expect(await sitemap.text()).not.toContain("<loc>");
  } else {
    expect(await robots.text()).toContain("Disallow: /platform/");
    expect(await sitemap.text()).toContain("/features</loc>");
  }
  await page.goto("/pricing");
  await expect(page.getByText("Оплата на сайте не подключена.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /оплатить/i })).toHaveCount(0);
  await page.goto("/legal/privacy");
  await expect(page.getByText("Текст не опубликован", { exact: false })).toBeVisible();
  await page.goto("/blog");
  await expect(page.getByText("кейсы клиентов пока не опубликованы", { exact: false })).toBeVisible();
  const demo = await page.goto("/demo/example");
  expect(demo?.status()).toBe(404);
  const examples = await page.goto("/demo/examples");
  expect(examples?.status()).toBe(404);
  const audio = await page.request.get("/audio/demos/clinic-ru.mp3");
  expect(audio.status()).toBe(404);
});

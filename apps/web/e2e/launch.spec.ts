import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";

// B01–B02: новая пустая компания и модератор (seed_pilot). Кабинет показывает только факты с сервера.
const email = process.env.E2E_EMPTY_OWNER_EMAIL ?? "e2e.empty@example.com";
const password = process.env.PROVISION_PASSWORD ?? "local-e2e-password-only";
const backend = process.env.E2E_DJANGO_URL ?? "http://127.0.0.1:8000/api/v1";
const moderator = process.env.E2E_MODERATOR_EMAIL ?? "e2e.moderator@example.com";
const moderatorTotp = process.env.PROVISION_MODERATOR_TOTP ?? "JBSWY3DPEHPK3PXP";
const consoleUrl = new URL("/admin/", backend).href;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>> = [];
let token = "";
function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest(); const offset = mac[19]! & 15;
  return ((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}
const headers = () => ({ Authorization: `Bearer ${token}` });
const read = async (page: Page, name: string) => (await page.request.get(`${backend}/read/${name}/`, { headers: headers() })).json();
const cmd = async (page: Page, name: string, ...args: unknown[]) => page.request.post(`${backend}/commands/${name}/`, { headers: headers(), data: { args } });

test.describe.configure({ mode: "serial" });
test("Launch: owner of an empty company signs in and sees no completed steps", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByLabel("Код из приложения аутентификации")).toBeVisible();
  const secret = await page.locator("code").textContent();
  await page.getByLabel("Код из приложения аутентификации").fill(totp(secret!.trim()));
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 30_000 });
  cookies = await context.cookies(); token = cookies.find((c) => c.name === "all_django_session")!.value;
  await expect(page.getByTestId("launch-checklist").locator("li")).toHaveCount(8);
  await expect(page.getByTestId("launch-checklist").locator('li[data-done="true"]')).toHaveCount(0);
});
test.beforeEach(async ({ context }) => { if (cookies.length) await context.addCookies(cookies); });

test("Launch: import step invents nothing", async ({ page }) => {
  await page.goto("/onboarding/2");
  await expect(page.getByTestId("onboarding-import")).toContainText("пока недоступно");
  await expect(page.getByText("Ахунбаева")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Разобрать" })).toHaveCount(0);
  expect((await read(page, "getQuestionnaire")).fields).toEqual({});
});

test("Launch: typed values reach the server, a rejected value is shown and not lost silently", async ({ page }) => {
  await page.goto("/onboarding/1");
  await page.getByRole("button", { name: "Автосервис" }).click();
  await page.getByRole("link", { name: "Далее" }).click();
  await expect(page).toHaveURL(/onboarding\/2/);
  await page.reload();
  await expect(page.locator('a[href="/onboarding/1"][data-done="true"]').first()).toBeVisible();
  expect((await read(page, "getQuestionnaire")).fields["company.sphere"]).toBe("autoservice");
  await page.goto("/onboarding/4");
  await page.locator('[id="f-branch.phones"]').fill("123");
  await expect(page.getByRole("alert").filter({ hasText: "Не сохранено" })).toBeVisible();
  await page.locator('[id="f-branch.phones"]').fill("+996555123456");
  await expect(page.getByRole("alert").filter({ hasText: "Не сохранено" })).toHaveCount(0);
  await expect.poll(async () => (await read(page, "getQuestionnaire")).fields["branch.phones"]).toBe("+996555123456");
  await page.locator('[id="f-branch.landmarks"]').fill("Возле парка");
  await page.getByRole("link", { name: "Назад" }).click();
  await expect(page).toHaveURL(/onboarding\/3/);
  await page.goBack();
  await expect(page.locator('[id="f-branch.landmarks"]')).toHaveValue("Возле парка");
});

test("Launch: moderation is sent only after publication and survives reload", async ({ page }) => {
  await page.goto("/onboarding/10");
  const box = page.getByTestId("onboarding-moderation");
  await expect(box.getByRole("button", { name: "Отправить на модерацию" })).toBeDisabled();
  await expect(box.getByRole("button", { name: "Опубликовать анкету" })).toBeDisabled();
  expect((await cmd(page, "submitModeration")).status()).toBe(400);

  // Остальные обязательные поля заполняем через API, публикацию и отправку выполняем в интерфейсе.
  const { BLOCKS } = await import("@all/dialog");
  const hours = { mon: [["09:00", "18:00"]] };
  for (const f of BLOCKS.flatMap((b) => b.fields)) {
    if (f.key.startsWith("booking.")) continue; // правила записи не обязательны, пока ассистент не записывает
    const value = f.key === "company.sphere" ? "autoservice" : f.key === "style.languages" ? ["ru"] : f.kind === "phones" ? "+996555123456" : f.kind === "hours" ? hours
      : f.kind === "select" ? f.options![0] : f.key === "style.greeting" ? "Здравствуйте, я виртуальный помощник." : "Значение E2E";
    expect((await cmd(page, "setField", f.key, value)).status(), f.key).toBe(200);
  }
  expect((await cmd(page, "upsertServices", [1, 2, 3, 4, 5].map((n) => ({ name: `Услуга ${n}`, priceType: "exact", priceMin: 1000, active: true })))).status()).toBe(200);
  expect((await cmd(page, "upsertFaq", Array.from({ length: 10 }, (_, n) => ({ question: `Вопрос ${n}`, shortAnswer: "Ответ", active: true })))).status()).toBe(200);

  await page.reload();
  await box.getByRole("button", { name: "Опубликовать анкету" }).click();
  await expect(box.getByRole("button", { name: "Отправить на модерацию" })).toBeEnabled({ timeout: 15_000 });
  await box.getByRole("button", { name: "Отправить на модерацию" }).click();
  await expect(box).toHaveAttribute("data-status", "queued", { timeout: 15_000 });
  await page.reload();
  await expect(box).toHaveAttribute("data-status", "queued");
  await page.goto("/app");
  const list = page.getByTestId("launch-checklist");
  await expect(list.locator('[data-step="publish"]')).toHaveAttribute("data-done", "true");
  await expect(list.locator('[data-step="moderation"]')).toHaveAttribute("data-done", "false");
  await expect(list.locator('[data-step="moderation"]')).toContainText("на проверке");
});

test("Moderation: return with a reason, resubmit, approve; the line still waits for payment and a number", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const platform = await browser.newContext();
  const admin = await platform.newPage();
  await admin.goto(`${consoleUrl}login/?next=/admin/core/moderation/`);
  await admin.locator("#id_username").fill(moderator);
  await admin.locator("#id_password").fill(password);
  await admin.locator("#id_otp").fill(totp(moderatorTotp));
  await admin.locator('input[type="submit"]').click();
  const openRequest = async () => {
    await admin.goto(`${consoleUrl}core/moderation/?status__exact=queued`);
    await admin.getByRole("link", { name: "E2E пустая компания" }).first().click();
  };
  await openRequest();
  await expect(admin.getByText("Значение E2E").first()).toBeVisible();
  await admin.getByRole("button", { name: "Вернуть на доработку" }).click();
  await expect(admin.getByText("Укажите причину: владелец увидит её в кабинете.")).toBeVisible();
  await admin.locator("#moderation-reason").fill("Уточните цены на услуги");
  await admin.getByRole("button", { name: "Вернуть на доработку" }).click();
  await expect(admin.getByText("Решение сохранено")).toBeVisible();

  await page.goto("/onboarding");
  await expect(page).toHaveURL(/onboarding\/10$/);
  const box = page.getByTestId("onboarding-moderation");
  await expect(box).toHaveAttribute("data-status", "returned");
  await expect(box).toContainText("Уточните цены на услуги");
  const notes = await read(page, "getNotifications");
  expect(notes.filter((n: { kind: string }) => n.kind === "moderation")).toHaveLength(1);
  await box.getByRole("button", { name: "Опубликовать анкету" }).click();
  await expect.poll(async () => (await read(page, "getQuestionnaire")).published.version).toBe(2);
  await box.getByRole("button", { name: "Отправить на модерацию" }).click();
  await expect(box).toHaveAttribute("data-status", "queued", { timeout: 15_000 });
  await expect(page.getByTestId("moderation-history")).toContainText("возвращена на доработку");

  await openRequest();
  await admin.getByRole("button", { name: "Одобрить версию 2" }).click();
  await expect(admin.getByText("Решение сохранено")).toBeVisible();
  await page.goto("/app");
  const list = page.getByTestId("launch-checklist");
  for (const [key, done] of [["moderation", "true"], ["active", "true"], ["billing", "false"], ["number", "false"]] as const)
    await expect(list.locator(`[data-step="${key}"]`)).toHaveAttribute("data-done", done);
  const denied = await cmd(page, "setAiMode", "on");
  expect(denied.status()).toBe(400);
  expect((await denied.json()).reasons).not.toContain("moderation_pending");
  await platform.close();
});

test("Launch: billing and public pages promise nothing the server cannot do", async ({ page }) => {
  await page.goto("/app/billing");
  await expect(page.getByTestId("billing-manual")).toBeVisible();
  await expect(page.getByRole("button", { name: /\+\d+ мин/ })).toHaveCount(0);
  for (const path of ["/pricing", "/"]) {
    await page.goto(path);
    await expect(page.getByTestId("prices-on-request")).toBeVisible();
    await expect(page.getByText("15 900")).toHaveCount(0);
  }
});

test("Launch: no horizontal overflow on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of ["/app", "/onboarding/2", "/onboarding/10", "/app/billing", "/pricing"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
  }
});

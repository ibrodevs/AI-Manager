import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
async function demoSignIn(page: Page, role: "ADMIN" | "OWNER") {
  const prefix = "E2E_S7_DEMO_" + role + "_";
  const email = process.env[prefix + "EMAIL"] || "s7.demo." + role.toLowerCase() + "@example.invalid";
  const password = process.env[prefix + "PASSWORD"], seed = process.env[prefix + "TOTP"];
  if (email !== "s7.demo." + role.toLowerCase() + "@example.invalid" || !password || !seed || !/^[A-Z2-7]{32}$/.test(seed))
    throw new Error("Requires dedicated Stage 7 synthetic identities.");
  if (role === "ADMIN") await page.goto("/login?next=%2Fplatform");
  const submit = page.getByRole("button", { name: "Войти", exact: true });
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await submit.click();
  const otp = page.getByLabel("Код из приложения аутентификации");
  await expect(otp).toBeVisible();
  const remaining = 30000 - Date.now() % 30000;
  if (remaining < 7000) await new Promise(resolve => setTimeout(resolve, remaining + 400));
  const base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const digits = [...seed].map(c => base32.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((digits.match(/.{8}/g) ?? []).map(byte => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const code = (digest.readUInt32BE(digest[19]! & 15) & 0x7fffffff) % 1000000;
  await otp.fill(code.toString().padStart(6, "0"));
  await submit.click();
  await expect(page).toHaveURL(/\/(?:app(?:\/[^?]*)?|workspaces|platform(?:\/[^?]*)?|onboarding(?:\/\d+)?)(?:\?.*)?$/, { timeout: 45000 });
}

test.use({ viewport: { width: 360, height: 800 }, trace: "off", screenshot: "off", video: "off" });
test.skip(process.env.E2E_S7_BROWSER !== "1", "Uses a synthetic Stage 7 database.");
test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ baseURL }) => {
  const expected = process.env.E2E_S7_ALLOWED_ORIGIN;
  if (!baseURL || !expected || new URL(baseURL).origin !== new URL(expected).origin) throw new Error("An exact isolated origin is required.");
  const target = new URL(baseURL);
  if (["all-manager.vercel.app", "aimanagerbackend.pythonanywhere.com"].includes(target.hostname)
      || (target.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname))) {
    throw new Error("This test cannot run on production or an insecure remote website.");
  }
});

test("public demo has six roles and a separate revocable, consent-bound result", async ({ page, browser, baseURL, context }) => {
  await page.goto("/demo");
  await expect(page.getByText("Функция недоступна. Микрофон не запрашивается, вызов не начнётся.")).toBeVisible();
  await page.getByRole("link", { name: "Открыть интерактивное веб-демо" }).click();
  await expect(page.getByRole("heading", { name: "Интерактивное веб-демо" })).toBeVisible();
  await expect(page.getByLabel("Демо-роль").locator("option")).toHaveCount(6);
  await page.getByLabel("Демо-роль").selectOption("autoservice");
  await page.getByRole("button", { name: "Начать тестовую сессию" }).click();
  await expect(page.getByTestId("demo-session")).toContainText("Тестовая сессия открыта");
  const stored = (await context.cookies()).find(c => c.name.endsWith("all_demo_session"));
  expect(stored?.httpOnly).toBe(true);
  expect(stored?.secure).toBe(new URL(baseURL!).protocol === "https:");
  await page.getByLabel("Новая роль").selectOption("salon");
  await page.getByRole("button", { name: "Сменить роль" }).click();
  await expect(page.getByTestId("demo-summary")).toContainText("Салон красоты");
  await page.getByRole("button", { name: "Создать демо-заявку" }).click();
  await expect(page.getByTestId("demo-lead")).toHaveText("Демо-заявка: создана");
  await page.getByLabel("Демонстрационный слот").selectOption("demo-morning");
  await page.getByRole("button", { name: "Создать демо-запись" }).click();
  await expect(page.getByTestId("demo-booking")).toContainText("10:00");
  await page.getByRole("button", { name: "Завершить демосессию" }).click();
  await expect(page.getByTestId("demo-session")).toContainText("Тестовая сессия завершена");
  const share = await browser.newContext({ baseURL });
  const reader = await share.newPage();
  try {
    await reader.goto("/demo/web/result");
    await expect(reader.getByRole("status")).toContainText("Результат недоступен");
    await page.getByLabel("Разрешаю открыть вымышленный результат по временной ссылке.").check();
    await page.getByRole("button", { name: "Подготовить ссылку" }).click();
    await expect(page.getByRole("status")).toContainText("Сообщение не отправлено");
    const href = await page.getByLabel("Готовая ссылка").inputValue();
    // Do not print the link or write it to persistent test fixtures.
    expect(new URL(href).hash.length, "Shared token uses fragment only").toBe(44);
    await reader.goto(href);
    await expect(reader.getByTestId("demo-summary")).toContainText("Демо-заявка: создана");
    await expect(reader.getByTestId("demo-booking")).toContainText("10:00");
    expect(await reader.evaluate(() => location.hash === ""), "Fragment is removed after reading").toBe(true);
    await page.getByRole("button", { name: "Отозвать ссылку" }).click();
    await expect(page.getByRole("status")).toContainText("отозван");
    await reader.goto("/demo");
    await reader.goto(href);
    await expect(reader.getByRole("status")).toContainText("Результат недоступен");
  } finally { await share.close(); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Закрыть и отозвать доступ" }).click();
  await expect(page.getByRole("button", { name: "Начать тестовую сессию" })).toBeVisible();
});

test("a platform owner edits a role and reviews an explicitly supplied synthetic domain", async ({ page, browser, baseURL }) => {
  test.skip(process.env.E2E_S7_PRIVILEGED !== "1", "Requires separately seeded platform and owner MFA accounts.");
  test.setTimeout(180_000);
  await page.goto("/demo/web");
  await page.getByLabel("Демо-роль").selectOption("general");
  await page.getByLabel("Режим «Ваш бизнес»").check();
  await page.getByLabel("Адрес сайта компании").fill("https://stage-seven.example.invalid");
  await page.getByLabel("У меня есть разрешение использовать этот сайт. Я не передаю личные данные.").check();
  await page.getByRole("button", { name: "Начать тестовую сессию" }).click();
  await expect(page.getByTestId("demo-review")).toContainText("Ожидает ручной проверки");
  const code = await page.getByLabel("Код ручной проверки").inputValue();
  const registerHref = await page.getByRole("link", { name: "Создать аккаунт и продолжить перенос" }).getAttribute("href");
  expect(registerHref).toBe("/register?next=%2Fapp%2Fdemo-import");

  const account = await browser.newContext({ baseURL });
  const portal = await account.newPage();
  try {
    await demoSignIn(portal, "ADMIN");
    await portal.getByRole("link", { name: "Веб-демо" }).click();
    await expect(portal.getByRole("heading", { name: "Демонстрационный сервис" })).toBeVisible();
    await portal.getByLabel("Шаблон демо-роли").selectOption("general");
    const description = portal.getByLabel("Описание шаблона");
    await expect(description).toBeVisible();
    const previous = await description.inputValue();
    const editor = portal.getByRole("button", { name: "Сохранить демо-шаблон" });
    await description.fill("Синтетическая проверка редактирования демо.");
    await editor.click();
    await expect(portal.getByText("Шаблон сохранён.", { exact: true })).toBeVisible();
    const listener = portal.waitForResponse(r => r.request().method() === "PATCH" && r.url().includes("/api/demonstration/admin/templates/") && r.ok());
    await description.fill(previous);
    await editor.click();
    await listener;

    await portal.getByLabel("Код демосессии").fill(code);
    await portal.getByLabel("Причина просмотра").fill("Синтетическая проверка разрешённого домена");
    await portal.getByRole("button", { name: "Найти демосессию" }).click();
    await expect(portal.getByText("Домен: https://stage-seven.example.invalid", { exact: true })).toBeVisible();
    await portal.getByLabel("Разрешённое название").fill("Синтетический бизнес");
    await portal.getByLabel("Разрешённое описание").fill("Вымышленное описание для проверки переноса в анкету");
    await portal.getByLabel("Причина решения").fill("Проверены вымышленные название и описание");
    await portal.getByRole("button", { name: "Сохранить решение" }).click();
    await expect(portal.getByTestId("demo-admin-review-status")).toContainText("Одобрено");

    const owner = await browser.newContext({ baseURL });
    try {
      const cabinet = await owner.newPage();
      await cabinet.goto(registerHref!);
      const acceptedSignIn = cabinet.getByRole("link", { name: "Войти", exact: true });
      await expect(acceptedSignIn).toHaveAttribute("href", "/login?next=%2Fapp%2Fdemo-import");
      await acceptedSignIn.click();
      await demoSignIn(cabinet, "OWNER");
      await expect(cabinet).toHaveURL(/\/workspaces\?continue=demo-import$/);
      await expect(cabinet.getByTestId("demo-workspace-intent")).toBeVisible();
      await cabinet.getByRole("link", { name: "Мой аккаунт" }).click();
      await expect(cabinet).toHaveURL(/\/account\?continue=demo-import$/);
      await cabinet.locator('a[href="/workspaces?continue=demo-import"]').click();
      await Promise.all([
        cabinet.waitForURL(/\/app\/demo-import$/, { waitUntil: "load" }),
        cabinet.getByRole("button", { name: "Выбрать компанию для переноса" }).click(),
      ]);
      await expect(cabinet).toHaveURL(/\/app\/demo-import$/);
      await expect(cabinet.getByRole("heading", { name: "Перенос данных веб-демо" })).toBeVisible();
      const codeInput = cabinet.getByLabel("Код веб-демо");
      await expect(codeInput).toBeEnabled();
      await codeInput.fill(code);
      expect(await codeInput.evaluate(input => (input as HTMLInputElement).value.length)).toBe(32);
      const [previewResponse] = await Promise.all([
        cabinet.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/demonstration/transfer/preview", { timeout: 12000 }),
        cabinet.getByRole("button", { name: "Предпросмотр переноса" }).click(),
      ]);
      expect(previewResponse.status()).toBe(200);
      await expect(cabinet).toHaveURL(/\/app\/demo-import$/);
      await expect(cabinet.getByRole("heading", { name: /Перенос в черновик: Stage 7 Demonstration Lab/ })).toBeVisible();
      await expect(cabinet.getByText("Вымышленное описание для проверки переноса в анкету", { exact: true })).toBeVisible();
      await expect(cabinet.getByText("Не заменяем: Название компании", { exact: true })).toBeVisible();
      const confirm = cabinet.getByRole("button", { name: "Подтвердить перенос" });
      await cabinet.getByLabel("Подтверждаю указанные данные и текущую компанию.").check();
      await confirm.click();
      await expect(cabinet.getByTestId("demo-transfer-receipt")).toContainText("Подтверждённые данные перенесены в черновик.");
    } finally { await owner.close(); }
  } finally { await account.close(); }
  await page.getByRole("button", { name: "Закрыть и отозвать доступ" }).click();
});

async function fitsViewport(page: Page) {
  await expect(page.getByRole("main")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

test("RU and KY preserve the registration destination, typed contact and accessible layout", async ({ page }) => {
  await page.goto("/register?next=%2Fapp%2Fdemo-import");
  const form = page.getByTestId("login-form");
  await expect(form.getByRole("heading")).toHaveText("Регистрация");
  await form.locator("#email").fill("ux-demo@example.invalid");
  await page.getByRole("button", { name: "Кыргызча", exact: true }).click();
  await expect(form.getByRole("heading")).toHaveText("Каттоо");
  await expect(page.locator("html")).toHaveAttribute("lang", "ky");
  await expect(form.locator("#email")).toHaveValue("ux-demo@example.invalid");
  await expect(form.getByRole("note")).toHaveText("Бул байланыш үчүн ырастоо каналы туташкан эмес.");
  await expect(form.getByRole("button", { name: "Код алуу" })).toBeDisabled();
  await expect(form.getByText("Google аркылуу кирүү азырынча туташкан эмес.")).toBeVisible();
  await expect(form.getByRole("link", { name: "Кирүү" })).toHaveAttribute("href", "/login?next=%2Fapp%2Fdemo-import");
  await fitsViewport(page);
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/login", "/reset", "/register"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", "ky");
      await fitsViewport(page);
    }
  }
});

test("KY demo at 360px keeps the original lead role after switching and never claims link delivery", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Кыргызча", exact: true }).click();
  await expect(page.getByRole("button", { name: "Үн менен иштеген демону баштоо" })).toBeDisabled();
  await fitsViewport(page);
  await page.getByRole("link", { name: "Интерактивдүү веб-демону ачуу" }).click();
  await expect(page.getByLabel("Демо-роль").locator("option")).toHaveCount(6);
  await page.getByLabel("Демо-роль").selectOption("salon");
  await expect(page.getByRole("heading", { name: "Сулуулук салону · демо-компания" })).toBeVisible();
  await fitsViewport(page);
  await page.getByRole("button", { name: "Сыноо сессиясын баштоо" }).click();
  await expect(page.getByTestId("demo-summary")).toContainText("Азырынча аракеттер жок.");
  await page.getByRole("button", { name: "Демо-өтүнмө түзүү" }).click();
  await expect(page.getByTestId("demo-lead")).toHaveText("Демо-өтүнмө: түзүлдү");
  await page.getByLabel("Жаңы роль").selectOption("polyclinic");
  await page.getByRole("button", { name: "Ролду алмаштыруу" }).click();
  await expect(page.getByTestId("demo-lead")).toHaveText("Демо-өтүнмө: түзүлдү · Сулуулук салону");
  await page.getByLabel("Демонстрация үчүн убакыт").selectOption("demo-morning");
  await page.getByRole("button", { name: "Сыноо үчүн жазылуу" }).click();
  await expect(page.getByTestId("demo-booking")).toContainText("Кийинки сыноо күнү, 10:00");
  await fitsViewport(page);
  await page.getByRole("button", { name: "Демо-сессияны аяктоо" }).click();
  await page.getByLabel("Ойдон чыгарылган жыйынтыкты убактылуу шилтеме аркылуу ачууга уруксат берем.").check();
  await page.getByRole("button", { name: "Шилтемени даярдоо" }).click();
  await expect(page.getByRole("status")).toContainText("Билдирүү жөнөтүлгөн жок.");
  await fitsViewport(page);
  await page.getByRole("button", { name: "Шилтемени жокко чыгаруу" }).click();
  await expect(page.getByRole("status")).toContainText("Шилтеме аркылуу кирүү токтотулду.");
  await page.getByRole("button", { name: "Жабуу жана кирүүгө тыюу салуу" }).click();
  await expect(page.getByTestId("demo-summary")).toHaveCount(0);
});

test("failed reads offer a retry; an empty catalogue and an expired result are distinct states", async ({ page }) => {
  // Only negative states are injected. No mock is treated as evidence of a successful operation.
  const templates = "**/api/demonstration/templates";
  await page.route(templates, route => route.fulfill({ status: 503, json: { detail: "private diagnostic" } }));
  await page.goto("/demo/web");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Демонстрационный сервис временно недоступен.");
  await expect(page.getByText("private diagnostic")).toHaveCount(0);
  await page.unroute(templates);
  await page.route(templates, route => route.fulfill({ json: { enabled: true, templates: [] } }));
  await page.getByRole("button", { name: "Повторить загрузку" }).click();
  await expect(page.getByRole("status")).toContainText("В каталоге пока нет демонстрационных ролей.");
  await expect(page.getByRole("button", { name: "Начать тестовую сессию" })).toHaveCount(0);
  await page.unroute(templates);
  await page.goto("/demo/web");
  await expect(page.getByLabel("Демо-роль").locator("option")).toHaveCount(6);
  const result = "**/api/demonstration/session/result";
  await page.route(result, route => route.abort());
  await page.goto("/demo/web/result");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Не удалось загрузить результат.");
  await expect(page.getByText(/ссылка отозвана/)).toHaveCount(0);
  await page.unroute(result);
  await page.getByRole("button", { name: "Повторить загрузку" }).click();
  await expect(page.getByRole("status")).toContainText("Результат недоступен");
});

test("synthetic Django 429 uses Retry-After in RU and KY, not the upstream text", async ({ page }) => {
  test.skip(process.env.E2E_PM_FE_THROTTLE !== "1", "Requires a pre-seeded login cooldown for this synthetic contact.");
  await page.goto("/login");
  await page.locator("#email").fill("pmfe-limit@example.invalid");
  await page.locator("#password").fill("unused-synthetic-input");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  const error = page.getByTestId("login-error");
  await expect(error).toHaveText(/^Слишком много попыток\. Повторите через \d+ сек\.$/);
  await expect(page.getByRole("button", { name: "Войти", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Кыргызча", exact: true }).click();
  await expect(error).toHaveText(/^Өтө көп аракет жасалды\. \d+ секундадан кийин кайталаңыз\.$/);
  await fitsViewport(page);
});

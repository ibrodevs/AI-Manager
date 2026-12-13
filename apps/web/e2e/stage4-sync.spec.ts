import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

test.use({ viewport: { width: 360, height: 800 }, trace: "off", screenshot: "off", video: "off" });

const title = "Синтетическая заявка для сопоставления";
const sheet = "test_row_2";
const path = "/app/integrations/sync";
const exercise = process.env.SYNTHETIC_SYNC_E2E === "1";
const loopback = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
const narrow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

function isolated(baseURL: string | undefined) {
  const e = process.env;
  return baseURL && loopback(new URL(baseURL)) && e.DJANGO_API_URL && loopback(new URL(e.DJANGO_API_URL)) &&
    e.E2E_MODE === "django" && e.STAGE4_SYNTHETIC_ONLY === "1" && e.DJANGO_DEBUG === "1" &&
    e.COMMUNICATIONS_OUTBOUND_ENABLED === "0" && e.ALLOW_OUTBOUND_EMAIL === "0" &&
    (!e.E2E_S4_SYNC_EMAIL || e.E2E_S4_SYNC_EMAIL === "s4.sync@example.invalid");
}

// Only the test runner invokes this isolated management command. The cabinet has
// no route to select a transport, generate a receipt or execute an external read.
async function fixture(step: "outage" | "recover") {
  const dsn = process.env.SYNC_FIXTURE_DATABASE_URL;
  const address = URL.canParse(dsn ?? "") ? new URL(dsn!) : null;
  if (!exercise || !address || !loopback(address) || !["postgres:", "postgresql:"].includes(address.protocol) ||
      address.username !== "allmanager_runtime" || address.search || address.hash ||
      !/^\/(allmanager|pmfe|stage3_business|allmanager_synthetic_[a-z0-9_]+)$/.test(address.pathname)) {
    throw new Error("The guarded disposable PostgreSQL runtime is required.");
  }
  const cwd = resolve(process.env.SYNC_FIXTURE_DIR || "../../.backend");
  const result = await promisify(execFile)("python", ["manage.py", "exercise_sync_fixture", "--step", step], {
    cwd, timeout: 30000, env: { ...process.env, DATABASE_URL: dsn, REQUIRE_RESTRICTED_RUNTIME_DB: "1" },
  }).catch(() => null);
  const expected = step === "outage" ? "retry" : "read";
  if (!result?.stdout.includes("S4_SYNC " + expected + "; one local notification, no external delivery.")) {
    throw new Error("The isolated non-sending fixture could not verify " + step + ".");
  }
}

async function link(page: Page, key: string, target: string, remote: string) {
  await page.getByLabel("Внешняя система").selectOption(key);
  await page.getByLabel("Идентификатор тестовой цели").fill(target);
  await page.getByRole("button", { name: "Сохранить параметры" }).click();
  await expect(page.getByText("Параметры сохранены; внешний доступ не подтверждён")).toBeVisible();
  await page.getByLabel("Объект компании").selectOption({ label: "Заявка №1: " + title });
  await page.getByLabel("Внешний идентификатор").fill(remote);
  await page.getByRole("button", { name: "Сохранить сопоставление" }).click();
  await expect(page.getByRole("article", { name: remote })).toContainText(title);
  await narrow(page);
}

test("sync: one plan per mapping, a reviewed read only under the offline gate, and an honest CRM version conflict", async ({ page, context, baseURL }) => {
  test.setTimeout(175_000);
  if (exercise && !isolated(baseURL)) throw new Error("Only the fixed synthetic loopback profile can exercise an outage.");
  test.skip(!isolated(baseURL), "Requires an isolated, fresh Stage 4 PostgreSQL fixture with outbound disabled.");
  await stage4SignIn(page, "SYNC");
  await page.goto("/app/integrations");
  await page.getByRole("link", { name: "Внешние системы и синхронизация" }).click();
  await link(page, "google_sheets", "sheet-lab", sheet);
  const history = page.getByRole("region", { name: "Журнал интеграции" });
  const plan = page.getByRole("button", { name: "Подготовить план" });
  const waiting = "Ожидает подтверждённого тестового подключения";
  await expect(history).toContainText("История пока пуста");
  await plan.dblclick();
  await expect(history.getByText(waiting)).toHaveCount(1);
  await expect(plan).toHaveCount(0);
  await page.reload();
  await page.getByLabel("Внешняя система").selectOption("google_sheets");
  await expect(history.getByRole("listitem")).toHaveCount(1);
  await expect(plan).toHaveCount(0);

  if (exercise) await test.step("isolated outage, one saved notification, preserved source, reviewed read and recovery", async () => {
    const mapping = page.getByRole("article", { name: sheet });
    const retry = mapping.getByRole("button", { name: "Проверить перед повтором" });
    const confirm = mapping.getByRole("button", { name: "Подтвердить повторное чтение" });
    const feed = page.getByRole("region", { name: "Лента уведомлений" });
    const alert = history.getByRole("link", { name: "Уведомление сохранено в кабинете" });
    await expect(retry).toHaveCount(0);
    await fixture("outage");
    // Wait for a real read-only poll instead of triggering a new attempt.
    await expect(mapping.getByRole("alert")).toContainText("Не удалось прочитать данные");
    await expect(alert).toHaveCount(1);
    await expect(plan).toHaveCount(0);
    await narrow(page);
    await alert.click();
    await expect(feed.getByText("Ошибка интеграции", { exact: true })).toHaveCount(1);
    await page.goto(path);
    await page.getByLabel("Внешняя система").selectOption("google_sheets");
    await mapping.getByRole("link", { name: "Открыть заявку" }).click();
    const lead = page.getByRole("region", { name: "Карточка заявки" });
    await expect(lead.getByRole("heading", { name: title })).toBeVisible();
    await expect(lead.getByRole("combobox", { name: "Статус", exact: true })).toHaveValue("new");
    await page.goto(path);
    await page.getByLabel("Внешняя система").selectOption("google_sheets");
    await expect(confirm).toHaveCount(0);
    await retry.focus();
    await page.keyboard.press("Enter");
    await expect(mapping).toContainText("только для чтения");
    await expect(history.getByRole("listitem")).toHaveCount(1);
    await mapping.getByRole("button", { name: "Отмена", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await retry.click();
    await narrow(page);
    await confirm.dblclick();
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history).toContainText("Ожидает разрешённого чтения");
    await expect(retry).toHaveCount(0);
    await expect(plan).toHaveCount(0);
    await fixture("recover");
    await history.getByRole("button", { name: "Обновить журнал" }).click();
    await expect(history.getByRole("listitem").first()).toContainText("Данные прочитаны");
    await expect(history.getByRole("listitem").last()).toContainText("Не удалось прочитать данные");
    await expect(history).toContainText("только чтение, не запись или доставка");
    await expect(history).not.toContainText(/stable_row_snapshot_read|provider_read_failed|awaiting_external|reviewed_read_only/);
    await expect(alert).toHaveCount(1);
    await alert.click();
    await expect(feed.getByText("Ошибка интеграции", { exact: true })).toHaveCount(1);
    await page.goto(path);
  });

  await test.step("HTTP 201 with conflict does not claim success; only a reviewed mapping can produce a new plan", async () => {
    await link(page, "amocrm", "tenant-lab", "13002");
    const mapping = page.getByRole("article", { name: "13002" });
    await mapping.getByRole("link", { name: "Открыть заявку" }).click();
    const lead = page.getByRole("region", { name: "Карточка заявки" });
    await lead.getByRole("combobox", { name: "Статус", exact: true }).selectOption("in_progress");
    await lead.getByRole("button", { name: "Сохранить заявку" }).click();
    await expect(lead).toContainText("Новая → В работе");
    await page.goto(path);
    await page.getByLabel("Внешняя система").selectOption("amocrm");
    await plan.click();
    await expect(mapping.getByRole("alert")).toContainText("Конфликт версий");
    await expect(history).toContainText("Запись компании изменилась");
    await expect(page.getByRole("main")).not.toContainText("План проверен");
    await expect(plan).toHaveCount(0);
    await narrow(page);
    await mapping.getByRole("button", { name: "Пересмотреть версию" }).click();
    await expect(mapping).toContainText("Локальная версия пересмотрена");
    await expect(history.getByRole("listitem")).toHaveCount(1);
    await plan.click();
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history.getByRole("listitem").first()).toContainText(waiting);
    await expect(history.getByRole("listitem").last()).toContainText("Конфликт версий");
  });

  await context.addCookies([{ url: new URL(page.url()).origin, name: "locale", value: "ky" }]);
  await page.reload();
  await page.getByLabel("Тышкы система").selectOption("amocrm");
  const journal = page.getByRole("region", { name: "Интеграция журналы" });
  await expect(journal).toContainText("Версиялар дал келбейт");
  await expect(journal).toContainText("Ырасталган сыноо туташуусун күтүүдө");
  if (exercise) {
    await page.getByLabel("Тышкы система").selectOption("google_sheets");
    await expect(journal).toContainText("Маалымат окулду");
    await expect(journal).toContainText("Маалыматты окуу мүмкүн болгон жок");
  }
  await expect(journal).not.toContainText(/local_revision_changed|awaiting_external|retry|unknown|provider_read_failed/);
  await narrow(page);
});

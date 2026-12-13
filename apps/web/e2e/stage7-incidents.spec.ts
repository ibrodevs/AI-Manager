import { expect, test, type Page } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";

test.use({ viewport: { width: 360, height: 800 }, trace: "off", video: "off", screenshot: "off" });
test.skip(process.env.E2E_S7_BROWSER !== "1" || process.env.E2E_S7_PRIVILEGED !== "1",
  "Requires an isolated, fresh PostgreSQL demonstration suite with seed_platform_fixture.");

const endpoint = "/api/platform-management/incidents";
const path = "/platform/incidents";
const key = "INC-70125";
const ticket = "OPS-904412";
const row = (page: Page) => page.getByRole("article", { name: key });
const narrow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

async function register(page: Page, severity: "high" | "low" = "high") {
  await page.getByText("Новый инцидент", { exact: true }).click();
  const form = page.getByRole("form", { name: "Новый инцидент" });
  await form.getByLabel("Номер инцидента").fill(key);
  await form.getByLabel("Компонент").selectOption("database");
  await form.getByLabel("Серьёзность").selectOption(severity);
  await form.getByLabel("Основание операции").fill(ticket);
  await narrow(page);
  await form.getByRole("button", { name: "Зарегистрировать инцидент" }).click();
}

test("incidents: owner lifecycle, counters, conflict, empty, outage and read-only/denied roles on 360px", async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000);
  const origin = process.env.E2E_S7_ALLOWED_ORIGIN;
  if (!origin || !baseURL || new URL(baseURL).origin !== new URL(origin).origin ||
      !["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseURL).hostname)) {
    throw new Error("Incidents are created only on an explicitly selected loopback test origin.");
  }
  const contexts = await Promise.all([browser.newContext({ baseURL }), browser.newContext({ baseURL })]);
  const [engineer, sales] = await Promise.all(contexts.map(ctx => ctx.newPage()));
  if (!engineer || !sales) throw new Error("Missing test browser.");
  try {
    await Promise.all([
      stage5SignIn(page, "ACCESS_OWNER", { returnTo: "/platform" }),
      stage5SignIn(engineer, "PUBLIC_DENIED", { returnTo: "/platform" }),
      stage5SignIn(sales, "MOD_DENIED", { returnTo: "/platform" }),
    ]);
    await expect(page.getByTestId("incident-count-total")).toHaveText("0");
    await page.getByRole("link", { name: "Открыть журнал инцидентов" }).click();
    await expect(page.getByText("В журнале пока нет инцидентов.")).toBeVisible();
    await narrow(page);
    await register(page);
    await expect(page.getByText("Инцидент " + key + " зарегистрирован.")).toBeVisible();
    await expect(row(page)).toContainText("Открыт");
    await expect(page.getByTestId("incident-count-open")).toHaveText("1");
    await register(page);
    await expect(page.getByText(/Дубликат не создан/)).toBeVisible();
    await expect(page.getByTestId("incident-count-total")).toHaveText("1");
    await register(page, "low");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("номер занят");
    await expect(row(page)).toContainText("Высокая");

    const stale = await page.context().newPage();
    await stale.goto(path);
    await expect(row(stale)).toContainText("Открыт");
    for (const target of [page, stale]) {
      await row(target).getByLabel("Основание операции").fill(ticket);
      await row(target).getByRole("button", { name: "Взять в работу" }).click();
      await expect(row(target).getByRole("button", { name: "Отметить решённым" })).toBeVisible();
    }
    await expect(stale.getByRole("main").getByRole("alert")).toContainText("Данные уже изменились");
    await stale.close();
    await expect(page.getByTestId("incident-count-inProgress")).toHaveText("1");

    await engineer.goto(path);
    await expect(engineer.getByRole("note")).toContainText("Только просмотр");
    await expect(row(engineer)).toContainText("В работе");
    await expect(engineer.getByText("Новый инцидент", { exact: true })).toHaveCount(0);
    await expect(engineer.getByLabel("Основание операции")).toHaveCount(0);
    const rights = await engineer.evaluate(async ({ endpoint, ticket }) => {
      const response = await fetch(endpoint, { cache: "no-store" });
      const json = await response.json();
      const item = json.result.items[0];
      const blocked = await fetch(endpoint + "/" + item.id, { method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: item.version, status: "resolved", reason: ticket }) });
      return [response.headers.get("cache-control"), JSON.stringify(json).includes(ticket), blocked.status];
    }, { endpoint, ticket });
    expect(rights).toEqual(["private, no-store", false, 403]);
    await expect(sales.getByTestId("incident-counters")).toHaveCount(0);
    await expect(sales.getByRole("link", { name: "Инциденты", exact: true })).toHaveCount(0);
    await sales.goto(path);
    await expect(sales.getByRole("main").getByRole("alert")).toContainText("Нет доступа к инцидентам");
    expect(await sales.evaluate(async url => (await fetch(url)).status, endpoint)).toBe(403);

    await row(page).getByLabel("Основание операции").fill(ticket);
    await row(page).getByRole("checkbox").check();
    await row(page).getByRole("button", { name: "Отметить решённым" }).click();
    await expect(page.getByTestId("incident-count-resolved")).toHaveText("1");
    await expect(row(page).getByRole("button")).toHaveCount(0);
    const filters = page.getByRole("group", { name: "Фильтры журнала" });
    await filters.getByLabel("Статус").selectOption("open");
    await expect(page.getByText("По этим фильтрам инцидентов нет.")).toBeVisible();
    await expect(page.getByTestId("incident-count-resolved")).toHaveText("1");

    // Inject only a read outage, never a successful incident write.
    await page.route("**/api/platform-management/incidents?*", route => route.abort());
    await page.getByRole("button", { name: "Обновить список" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Не удалось загрузить журнал");
    await expect(page.getByTestId("incident-counters")).toHaveCount(0);
    await page.unroute("**/api/platform-management/incidents?*");
    await page.getByRole("button", { name: "Повторить загрузку" }).click();
    await page.getByRole("button", { name: "Сбросить фильтры" }).click();
    await expect(row(page)).toContainText("База данных");
    await page.getByRole("button", { name: "Кыргызча", exact: true }).click();
    await expect(row(page)).toContainText("Маалымат базасы");
    await expect(row(page)).toContainText("Чечилди");
    await narrow(page);
    await page.goto("/platform");
    await expect(page.getByTestId("incident-count-resolved")).toHaveText("1");
    await expect(page.getByTestId("incident-count-total")).toHaveText("1");
    await narrow(page);
  } finally {
    await Promise.all(contexts.map(ctx => ctx.close()));
  }
});

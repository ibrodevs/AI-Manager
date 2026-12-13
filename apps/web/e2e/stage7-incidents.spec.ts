import { expect, test, type Page } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";

test.use({ viewport: { width: 360, height: 800 }, trace: "off", video: "off", screenshot: "off" });
test.skip(process.env.E2E_S7_BROWSER !== "1" || process.env.E2E_S7_PRIVILEGED !== "1",
  "Requires an isolated, fresh PostgreSQL demonstration suite with seed_platform_fixture.");

test.beforeEach(async ({ baseURL }) => {
  const origin = process.env.E2E_S7_ALLOWED_ORIGIN;
  if (!origin || !baseURL || new URL(baseURL).origin !== new URL(origin).origin ||
      !["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseURL).hostname)) {
    throw new Error("Incidents are created only on an explicitly selected loopback test origin.");
  }
});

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

const settingsPath = "/platform/settings";
const settingsAPI = "/api/platform-management/control/settings";
const preview = (page: Page) => page.getByTestId("incident-preview");
const version = (page: Page) => page.getByTestId("settings-version");

async function storeSettings(page: Page, reason: string, expected: number) {
  await page.getByLabel("Основание изменения").fill(reason);
  await page.getByRole("button", { name: "Сохранить настройки" }).click();
  await expect(version(page)).toHaveText("Версия: " + expected);
  await expect(page.getByRole("status")).toContainText("Настройки сохранены.");
}

test("incident display settings: role-scoped preview, real pagination, version conflict and audited reset", async ({ page, baseURL, browser }) => {
  test.setTimeout(180_000);
  const contexts = await Promise.all([browser.newContext({ baseURL }), browser.newContext({ baseURL }), browser.newContext({ baseURL })]);
  const [engineer, support, sales] = await Promise.all(contexts.map(ctx => ctx.newPage()));
  if (!engineer || !support || !sales) throw new Error("Missing isolated role.");
  try {
    await Promise.all([
      stage5SignIn(page, "PLATFORM", { returnTo: "/platform" }),
      stage5SignIn(engineer, "PUBLIC_DENIED", { returnTo: "/platform" }),
      stage5SignIn(support, "ACCESS_STAFF", { returnTo: "/platform" }),
      stage5SignIn(sales, "PUBLIC", { returnTo: "/platform" }),
    ]);
    await expect(preview(page)).toHaveCount(0);
    await expect(support.getByRole("link", { name: "Настройки инцидентов" })).toHaveCount(0);
    await support.goto(settingsPath);
    await expect(support.getByRole("main").getByRole("alert")).toContainText("Нет доступа к настройкам");
    expect(await support.evaluate(async url => (await fetch(url)).status, settingsAPI)).toBe(403);

    // An outage must never fill in editable defaults.
    await page.route("**" + settingsAPI, route => route.abort());
    await page.getByRole("link", { name: "Настройки инцидентов" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Не удалось получить настройки");
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.unroute("**" + settingsAPI);
    await page.getByRole("button", { name: "Обновить настройки" }).click();
    await expect(version(page)).toHaveText("Версия: 0");
    await narrow(page);
    const stale = await page.context().newPage();
    await stale.goto(settingsPath);
    await expect(version(stale)).toHaveText("Версия: 0");
    await page.getByRole("checkbox").check();
    await page.getByLabel("Сколько инцидентов показывать").selectOption("2");
    await page.getByLabel("Порядок в журнале").selectOption("active_first");
    await expect(page.getByRole("button", { name: "Сохранить настройки" })).toBeDisabled();
    await storeSettings(page, "OPS-88101", 1);

    await stale.getByRole("checkbox").check();
    await stale.getByLabel("Основание изменения").fill("OPS-88102");
    await stale.getByRole("button", { name: "Сохранить настройки" }).click();
    await expect(stale.getByRole("main").getByRole("alert")).toContainText("Ваши правки не сохранены.");
    await expect(stale.getByRole("button", { name: "Сохранить настройки" })).toBeDisabled();
    await stale.getByRole("button", { name: "Обновить настройки" }).click();
    await expect(version(stale)).toHaveText("Версия: 1");
    await stale.close();

    await engineer.goto(settingsPath);
    await expect(engineer.getByRole("note")).toContainText("Только просмотр");
    await expect(engineer.getByText("Только владельцы платформы", { exact: true })).toBeVisible();
    await expect(engineer.getByRole("form")).toHaveCount(0);
    const results = await engineer.evaluate(async url => {
      const read = await fetch(url);
      const data = (await read.json()).result;
      const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: data.version, reason: "OPS-38105", incidentPreviewEnabled: false,
          incidentPreviewAudience: "operators", incidentPreviewLimit: 5, incidentOrder: "newest" }) });
      return [data.canManage, Object.hasOwn(data, "reason"), response.status];
    }, settingsAPI);
    expect(results).toEqual([false, false, 403]);
    await engineer.goto("/platform");
    await expect(preview(engineer)).toHaveCount(0);
    await page.goto("/platform");
    await expect(preview(page)).toContainText("Незакрытых инцидентов нет.");

    // Seed eleven real audit-backed signals through the same restricted BFF.
    // Resolve the newest one to make both list orderings distinguishable.
    const created = await page.evaluate(async url => {
      const statuses: number[] = [];
      let last: { id: string; version: number } | undefined;
      for (let i = 0; i < 11; i++) {
        const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signalKey: "OPS-" + (29100 + i), component: "worker", severity: "medium", reason: "OPS-40102" }) });
        statuses.push(response.status);
        if (!response.ok) return statuses;
        last = (await response.json()).result.incident;
      }
      for (const status of ["in_progress", "resolved"]) {
        if (!last) throw new Error("Missing synthetic signal");
        const response = await fetch(url + "/" + last.id, { method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: last.version, status, reason: "OPS-40103" }) });
        statuses.push(response.status);
        if (!response.ok) return statuses;
        last = (await response.json()).result;
      }
      return statuses;
    }, endpoint);
    expect(created).toEqual([...Array(11).fill(201), 200, 200]);
    await page.reload();
    await expect(preview(page).getByRole("listitem")).toHaveCount(2);
    await expect(preview(page).getByRole("listitem").first()).toContainText("OPS-29109");
    await expect(preview(page)).not.toContainText("OPS-29110");
    await narrow(page);
    await page.goto(path);
    await expect(page.getByRole("article")).toHaveCount(10);
    await expect(page.getByRole("article").first()).toContainText("OPS-29109");
    await page.getByRole("button", { name: "Следующая страница" }).click();
    await expect(page.getByRole("article").first()).toContainText("OPS-29110");
    await page.getByRole("button", { name: "Предыдущая страница" }).click();
    await expect(page.getByRole("article").first()).toContainText("OPS-29109");

    await page.goto(settingsPath);
    await page.getByLabel("Кто видит краткий список").selectOption("operators");
    await storeSettings(page, "OPS-88103", 2);
    for (const reviewer of [engineer, support]) {
      await reviewer.goto("/platform");
      await expect(preview(reviewer).getByRole("listitem")).toHaveCount(2);
    }
    await sales.goto("/platform");
    await expect(sales.getByRole("heading", { name: "Обзор платформы" })).toBeVisible();
    await expect(preview(sales)).toHaveCount(0);
    await page.getByRole("button", { name: "Кыргызча", exact: true }).click();
    await page.getByRole("button", { name: "Демейки маанилерди кайтаруу" }).click();
    const confirm = page.getByRole("button", { name: "Жөндөөлөрдү баштапкы абалга кайтарууну ырастоо" });
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Өзгөртүүнүн негизи").fill("OPS-88104");
    await narrow(page);
    await confirm.click();
    await expect(version(page)).toHaveText("Нускасы: 3");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await page.reload();
    await expect(page.getByLabel("Көрсөтүлүүчү окуялардын саны")).toHaveValue("3");
    await page.goto("/platform");
    await expect(preview(page)).toHaveCount(0);
    await expect(page.getByTestId("incident-count-open")).toHaveText("10");
    await page.goto(path);
    await expect(page.getByRole("article").first()).toContainText("OPS-29110");
  } finally {
    await Promise.all(contexts.map(ctx => ctx.close()));
  }
});

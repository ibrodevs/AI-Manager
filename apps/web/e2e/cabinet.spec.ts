import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, phone = "+996555100200") {
  await page.goto("/login");
  await page.getByLabel("Телефон или email").fill(phone);
  await page.getByRole("button", { name: "Получить код" }).click();
  await page.getByLabel("Цифра 1").fill("0");
  await page.keyboard.type("00000");
  await page.waitForURL("**/app");
}

test("вход по телефону ≤ 3 действий и Обзор без прокрутки на 1440×900", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Обзор" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
  expect(overflow).toBe(false);
});

test("звонки: J открывает следующий, клик по реплике перематывает", async ({ page }) => {
  await login(page);
  await page.goto("/app/calls");
  await page.locator("tbody tr").first().click();
  await expect(page.getByText("Расшифровка", { exact: false })).toBeVisible();
  await page.keyboard.press("j");
  await expect(page).toHaveURL(/open=/);
});

test("заявка: закрытие без результата требует причину", async ({ page }) => {
  await login(page);
  await page.goto("/app/leads");
  // по умолчанию — канбан; открываем первую карточку в колонке «Новая»
  await page.locator("section[role=listitem] li[draggable=true]").first().click();
  await page.getByTestId("lead-card").getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Закрыть без результата" }).click();
  await expect(page.getByRole("button", { name: "Закрыть без результата" }).last()).toBeDisabled();
});

test("анкета: тестовый чат отвечает по черновику", async ({ page }) => {
  await login(page);
  await page.goto("/app/knowledge");
  await page.getByPlaceholder("Спросите как клиент…").fill("Вы робот?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("виртуальный помощник", { exact: false }).last()).toBeVisible();
});

test("анкета: выбор языков остаётся после перезагрузки", async ({ page }) => {
  await login(page);
  await page.goto("/app/knowledge");
  await page.getByRole("navigation", { name: "Блоки" }).getByRole("button", { name: /Манера речи/ }).click();
  const languages = page.getByRole("group", { name: "Языки" });
  await expect(languages.getByRole("checkbox", { name: "Русский" })).toBeChecked();
  await languages.getByRole("checkbox", { name: "Кыргызский" }).check();
  await expect(page.getByText("Сохранено", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("navigation", { name: "Блоки" }).getByRole("button", { name: /Манера речи/ }).click();
  await expect(page.getByRole("group", { name: "Языки" }).getByRole("checkbox", { name: "Кыргызский" })).toBeChecked();
});

test("заявки: «Взять» прямо с карточки канбана, без открытия", async ({ page }) => {
  await login(page);
  await page.goto("/app/leads");
  const card = page.locator("section[role=listitem]").first().locator("li[draggable=true]").filter({ has: page.getByRole("button", { name: "Взять" }) }).first();
  await card.getByRole("button", { name: "Взять" }).click();
  await expect(page.getByText("Ответственный назначен").first()).toBeVisible();
});

test("календарь: месяц показывает загрузку наперёд и уводит в день", async ({ page }) => {
  await login(page);
  await page.goto("/app/calendar");
  await page.getByRole("radiogroup", { name: "Масштаб" }).getByRole("radio", { name: "Месяц" }).click();
  const grid = page.getByTestId("month-grid");
  // В сетке месяца семь колонок дней недели и хотя бы одна запись
  await expect(grid.getByText("Пн", { exact: true })).toBeVisible();
  await expect(grid.locator("button[aria-pressed]").first()).toBeVisible();
  // Клик по числу переводит в день
  await grid.getByRole("button", { name: /^\p{L}+, \d{1,2} \p{L}+$/u }).first().click();
  await expect(page.getByRole("radiogroup", { name: "Масштаб" }).getByRole("radio", { name: "День" })).toBeChecked();
});

test.describe("телефон 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("нижняя навигация работает, страницы не едут вбок", async ({ page }) => {
    await login(page);
    const bottom = page.getByRole("navigation", { name: "Нижняя навигация" });
    await expect(bottom).toBeVisible();
    // Боковое меню на телефоне скрыто
    await expect(page.getByRole("navigation", { name: "Основная навигация" })).toBeHidden();

    for (const [name, heading] of [["Заявки", "Заявки"], ["Контакты", "Контакты"], ["Обзор", "Обзор"]] as const) {
      await bottom.getByRole("link", { name }).click();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(wide, `${name}: горизонтальная прокрутка`).toBe(false);
    }
  });
});

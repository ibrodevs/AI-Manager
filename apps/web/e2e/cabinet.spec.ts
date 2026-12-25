import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, phone = "+996555100200") {
  await page.goto("/login");
  await page.getByLabel("Телефон или email").fill(phone);
  await page.getByRole("button", { name: "Получить код" }).click();
  await page.getByLabel("Цифра 1").fill("0");
  await page.keyboard.type("00000");
  await page.waitForURL("**/app");
}
/** Собственнику видны все разделы, но при входе у него ещё и код из приложения: берём готовую сессию */
const asOwner = (page: Page, baseURL?: string) => page.context().addCookies([{ name: "all_session", value: "u_owner", url: baseURL! }]);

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

  for (const [name, path] of [
    ["Чаты", "/app/inbox"], ["Календарь", "/app/calendar"], ["Анкета", "/app/knowledge"], ["Ассистент", "/app/assistant"], ["Аналитика", "/app/analytics"],
    ...["company", "branches", "notifications", "numbers", "api", "data", "security"].map((tab) => ["Настройки", `/app/settings/${tab}`] as const),
  ] as const) {
    test(`${name} помещается в ширину экрана: ${path}`, async ({ page, baseURL }) => {
      await asOwner(page, baseURL);
      await page.goto(path);
      await expect(page.getByRole("heading", { name, exact: true, level: 1 })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Нижняя навигация" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Основная навигация" })).toBeHidden();
      // Оболочка прячет всё, что шире экрана, поэтому одного документа мало: смотрим и раздел, и вкладку настроек.
      // Доски и таблицы листаются вбок внутри себя, им это можно
      const wide = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll("main, [data-testid=settings-body]")]
        .filter((el) => el.scrollWidth > el.clientWidth).map((el) => `${el.tagName} ${el.scrollWidth} > ${el.clientWidth}`));
      expect(wide).toEqual([]);
    });
  }

  test("календарь: месяц — список дней, нажатие открывает день", async ({ page }) => {
    await login(page);
    await page.goto("/app/calendar");
    const scale = page.getByRole("radiogroup", { name: "Масштаб" });
    await scale.getByRole("radio", { name: "Месяц" }).click();
    const list = page.getByTestId("month-list");
    await expect(list).toBeVisible();
    await expect(page.getByTestId("month-grid")).toBeHidden();
    await expect(list.getByText("Записей нет").first()).toBeAttached();
    await list.getByRole("button").filter({ hasText: /\d+ запис/ }).first().click();
    await expect(scale.getByRole("radio", { name: "День" })).toBeChecked();
  });

  test("ассистент: сначала голос, проверка AI свёрнута и открывается", async ({ page, baseURL }) => {
    await asOwner(page, baseURL);
    await page.goto("/app/assistant");
    await expect(page.getByRole("heading", { name: "Голос", exact: true })).toBeInViewport();
    const start = page.getByRole("button", { name: "Начать текстом" });
    await expect(start).toBeHidden();
    await page.getByRole("button", { name: "Протестировать AI" }).click();
    await expect(start).toBeVisible();
  });
});

test("анкета: уровень поля читается с клавиатуры", async ({ page }) => {
  await login(page);
  await page.goto("/app/knowledge");
  const level = page.getByRole("button", { name: "Обязательное" }).first();
  await expect(level).toBeVisible();
  await page.getByLabel("Название", { exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(level).toBeFocused();
  await expect(page.getByRole("tooltip", { name: "Обязательное" })).toBeVisible();
});

test("кыргызский интерфейс: меню, дата и подтверждение удаления без русских слов", async ({ page, baseURL }) => {
  await asOwner(page, baseURL);
  await page.context().addCookies([{ name: "locale", value: "ky", url: baseURL! }]);
  await page.goto("/app");
  await expect(page.getByRole("navigation", { name: "Негизги навигация" }).getByRole("link", { name: /Чалуулар/ })).toBeVisible();
  // В Chrome нет кыргызских дат: без своих правил он пишет «Friday, December 25»
  await expect(page.getByText(/^(Дүйшөмбү|Шейшемби|Шаршемби|Бейшемби|Жума|Ишемби|Жекшемби), \d{1,2}-\p{L}+, \d{2}:\d{2}$/u)).toBeVisible();
  await page.goto("/app/settings/data");
  await page.getByPlaceholder("+996 …").fill("+996555123456");
  await page.getByRole("button", { name: "Өчүрүү", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("биротоло өчүрүлөт", { exact: false })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Жокко чыгаруу" }).click();
});

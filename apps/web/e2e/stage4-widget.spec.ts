import { expect, test, type Page } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

const open = (visitor: Page) => visitor.getByRole("button", { name: /^Чат (?:тестовой компании|с компанией)$/ });
const composer = (visitor: Page) => visitor.getByLabel("Сообщение посетителя", { exact: true });

test("Stage 4: real separate-site widget, canonical Inbox, attachments and visitor-confirmed receipt", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const origin = process.env.E2E_S4_WIDGET_ORIGIN || "http://127.0.0.1:4311";
  expect(new URL(origin).origin).not.toEqual(new URL(baseURL!).origin);
  const session = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const guest = await session.newPage();
  const key = Date.now().toString(36);
  const requestText = `Гость с отдельного сайта ${key}`;
  const responseText = `Проверенный ответ сотрудника ${key}`;
  const guestFilename = `request-${key}.txt`;
  const staffFilename = `response-${key}.txt`;
  try {
    await stage4SignIn(page, "WIDGET_STAFF");
    await page.goto("/app/widget-settings");
    await page.getByRole("button", { name: "Отметить доступность на 20 минут" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Доступность включена" })).toBeVisible();
    // Operator opens Inbox *before* the visitor sends; reloading is not used.
    await page.goto("/app/inbox");
    await expect(page.getByLabel("Список диалогов")).toBeVisible();

    await guest.goto(origin);
    await expect(guest.getByRole("heading", { name: "Отдельный тестовый сайт компании" })).toBeVisible();
    await open(guest).click();
    await expect(guest.getByText("Оператор доступен", { exact: true })).toBeVisible();
    await guest.getByLabel("Имя (необязательно)").fill("Синтетический посетитель");
    await guest.getByRole("checkbox", { name: /Согласен на обработку/ }).check();
    await guest.getByRole("button", { name: "Начать чат" }).click();
    await expect(composer(guest)).toBeVisible();
    await composer(guest).fill(requestText);
    await guest.getByLabel("Прикрепить файл до 1 МБ").setInputFiles({
      name: guestFilename, mimeType: "text/plain", buffer: Buffer.from("Synthetic visitor attachment"),
    });
    await guest.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(guest.getByRole("log")).toContainText(requestText);

    await page.getByLabel("Список диалогов").getByRole("button").filter({ hasText: requestText }).click({ timeout: 20_000 });
    const messages = page.getByRole("list", { name: "История переписки" });
    await expect(messages).toContainText(requestText);
    await expect(messages.getByRole("link", { name: guestFilename })).toBeVisible();
    await page.getByRole("button", { name: "Перехватить диалог" }).click();
    await expect(page.getByLabel("Текущий статус")).toContainText("оператор", { ignoreCase: true });
    await page.getByLabel("Ручной ответ").fill(responseText);
    await page.getByLabel("Вложения ответа").setInputFiles({
      name: staffFilename, mimeType: "text/plain", buffer: Buffer.from("Synthetic operator attachment"),
    });
    await page.getByRole("button", { name: "Ответить клиенту" }).click();
    const reply = messages.getByRole("listitem").filter({ hasText: responseText });
    const receipt = reply.getByLabel("Статус доставки");
    await expect(receipt).toBeVisible();
    await expect(receipt).not.toHaveText(/^Доставлено$/);
    // Actual cross-origin render can only happen after the operator writes.
    await expect(guest.getByRole("log")).toContainText(responseText, { timeout: 20_000 });
    await expect(receipt).not.toHaveText(/^Доставлено$/);
    const downloadPromise = guest.waitForEvent("download");
    await guest.getByRole("button", { name: `Скачать: ${staffFilename}` }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(staffFilename);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream!) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe("Synthetic operator attachment");
    await guest.getByRole("button", { name: "Подтвердить прочтение" }).click();
    await expect(guest.getByText("Прочтение подтверждено", { exact: true })).toBeVisible();
    await expect(receipt).toHaveText("Доставлено", { timeout: 15_000 });

    await guest.reload();
    await open(guest).click();
    await expect(guest.getByRole("log")).toContainText(requestText);
    await expect(guest.getByRole("log")).toContainText(responseText);
    await expect(guest.getByText("Прочтение подтверждено", { exact: true })).toBeVisible();
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goto("/app/widget-settings");
    await page.getByRole("button", { name: "Снять отметку доступности" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Оператор отмечен как недоступный" })).toBeVisible();
    await guest.reload(); await open(guest).click();
    await expect(guest.getByText("Оператор сейчас не в сети", { exact: true })).toBeVisible();
    await expect(guest.getByText("Если нас нет онлайн, оставьте сообщение здесь.", { exact: true })).toBeVisible();
    await expect(guest.getByRole("log")).toContainText(responseText);
  } finally { await session.close(); }
});

import { expect, test, type Page } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

const open = (visitor: Page) => visitor.getByRole("button", { name: /^Чат (?:тестовой компании|с компанией)$/ });
const composer = (visitor: Page) => visitor.getByLabel("Сообщение посетителя", { exact: true });

test("Stage 4: real separate-site widget, canonical Inbox, attachments, receipt and one CRM widget lead", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const origin = process.env.E2E_S4_WIDGET_ORIGIN || "http://127.0.0.1:4311";
  for (const site of [origin, baseURL!]) expect(["127.0.0.1", "localhost", "[::1]"]).toContain(new URL(site).hostname);
  expect(process.env.STAGE4_SYNTHETIC_ONLY).toBe("1");
  expect(process.env.COMMUNICATIONS_OUTBOUND_ENABLED).toBe("0");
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

    await guest.setViewportSize({ width: 360, height: 800 });
    await guest.reload();
    await open(guest).click();
    await expect(guest.getByRole("log")).toContainText(requestText);
    await expect(guest.getByRole("log")).toContainText(responseText);
    await expect(guest.getByText("Прочтение подтверждено", { exact: true })).toBeVisible();
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // PRE-15.3-007: two real tabs of the same operator submit the same
    // conversation before polling replaces the form. Both must get one lead.
    const thread = page.url();
    expect(thread).toMatch(/\/app\/inbox\?open=[a-f0-9-]{36}$/);
    const title = "Заявка из виджета " + key;
    const detail = page.getByRole("region", { name: "Открытый диалог" });
    const lead = detail.getByRole("link", { name: "Открыть заявку" });
    const other = await page.context().newPage();
    try {
      await other.setViewportSize({ width: 360, height: 800 });
      await other.goto(thread);
      const tabs = [page, other];
      await Promise.all(tabs.map(tab => tab.getByLabel("Название заявки").fill(title)));
      await Promise.all(tabs.map(tab => tab.getByRole("button", { name: "Создать заявку" }).click()));
      for (const tab of tabs) await expect(tab.getByText("Заявка сохранена.", { exact: true })).toBeVisible();
      await expect(lead).toHaveAttribute("href", /^\/app\/leads\?open=[a-f0-9-]{36}$/);
      await expect(other.getByRole("link", { name: "Открыть заявку" })).toHaveAttribute("href", (await lead.getAttribute("href"))!);
    } finally { await other.close(); }

    const href = (await lead.getAttribute("href"))!;
    await lead.click();
    const card = page.getByRole("region", { name: "Карточка заявки" });
    const verifyLead = async () => {
      await expect(page).toHaveURL(href);
      await expect(card.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(card.getByText(/^#\d+ · Виджет$/)).toBeVisible();
      const row = page.getByRole("table").getByRole("link").filter({ hasText: title });
      await expect(row).toHaveCount(1);
      await expect(row).toHaveAttribute("href", href);
    };
    await verifyLead();
    await page.setViewportSize({ width: 360, height: 800 });
    await page.reload();
    await verifyLead();
    await page.goto("/app/widget-settings");
    await page.getByRole("button", { name: "Снять отметку доступности" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Оператор отмечен как недоступный" })).toBeVisible();
    await guest.reload(); await open(guest).click();
    await expect(guest.getByText("Оператор сейчас не в сети", { exact: true })).toBeVisible();
    await expect(guest.getByText("Если нас нет онлайн, оставьте сообщение здесь.", { exact: true })).toBeVisible();
    await expect(guest.getByRole("log")).toContainText(responseText);

    // A draft belongs to this visitor, not to the next user of the same device.
    const unsent = "Черновик первого посетителя";
    const file = guest.getByLabel("Прикрепить файл до 1 МБ");
    const collapse = guest.getByRole("button", { name: "Закрыть панель чата" });
    await composer(guest).fill(unsent);
    await file.setInputFiles({ name: "pending.txt", mimeType: "text/plain", buffer: Buffer.from("Unsent") });
    await collapse.click(); await open(guest).click();
    await expect(composer(guest)).toHaveValue(unsent);
    await expect(file).toHaveValue(/pending\.txt$/);

    await page.goto(thread);
    await expect(messages).toContainText(requestText);
    await expect(receipt).toHaveText("Доставлено");
    await expect(lead).toHaveAttribute("href", href);
    await expect(detail.getByRole("button", { name: "Создать заявку" })).toHaveCount(0);
    await detail.getByText("История перехватов и назначений").click();
    await expect(detail.getByRole("listitem").filter({ hasText: "Создана заявка" })).toHaveCount(1);
    await detail.getByRole("button", { name: "Закрыть диалог" }).click();
    await expect(detail.getByLabel("Текущий статус")).toHaveText("Архив");
    await expect(guest.getByRole("status")).toContainText("Диалог закрыт.");
    await expect(composer(guest)).toBeDisabled();
    await expect(composer(guest)).toHaveValue(unsent);
    await expect(file).toHaveValue(/pending\.txt$/);

    // Ending a session requires the server's 204, not an opaque preflight or a local reset.
    const finish = guest.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith("/finish"));
    await guest.getByRole("button", { name: "Завершить сеанс" }).click();
    expect((await finish).status()).toBe(204);
    await expect(guest.getByRole("status")).toHaveText("Сеанс завершён.");
    // Keep the same DOM: a page reload would itself discard the previous fields.
    await collapse.click(); await open(guest).click();
    const consent = guest.getByRole("checkbox", { name: /Согласен на обработку/ });
    await expect(consent).toBeVisible();
    await expect(consent).not.toBeChecked();
    await expect(guest.getByLabel("Имя (необязательно)")).toHaveValue("");
    await expect(guest.getByRole("log")).toBeEmpty();
    await consent.check();
    const start = guest.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith("/session"));
    await guest.getByRole("button", { name: "Начать чат" }).click();
    expect((await start).status()).toBe(201);
    await expect(composer(guest)).toBeEnabled();
    await expect(composer(guest)).toHaveValue("");
    await expect(file).toHaveValue("");
    await expect(guest.getByRole("log")).toBeEmpty();
  } finally { await session.close(); }
});

import { expect, test } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";

test("stage 3 CRM: a staff member persists contact, own lead, status, note and file", async ({ page, browser, baseURL }) => {
  test.setTimeout(150_000);
  const suffix = Date.now().toString().slice(-7);
  const contact = `Контакт CRM ${suffix}`;
  const lead = `Заявка CRM ${suffix}`;
  const number = `+99655${suffix}`;
  await stage3SignIn(page, "CRM_STAFF");
  await page.goto("/app/contacts");
  await page.getByRole("link", { name: "Новый контакт" }).click();
  await page.getByLabel("Имя контакта").fill(contact);
  await page.getByRole("textbox", { name: "Телефон", exact: true }).fill(number);
  await page.getByLabel("Email контакта").fill(`crm-${suffix}@example.invalid`);
  await page.getByRole("button", { name: "Создать контакт", exact: true }).click();
  await expect(page.getByRole("region", {name:"Карточка клиента"}).getByRole("heading",{name:contact,exact:true})).toBeVisible();
  await page.reload();
  const person = page.getByRole("region", {name:"Карточка клиента"});
  await expect(person).toContainText(number);
  await person.getByRole("link", { name: "Создать заявку" }).click();
  await page.getByLabel("Заголовок заявки").fill(lead);
  const assignee = page.getByRole("combobox", { name: "Ответственный", exact: true });
  await expect(assignee.locator("option")).toHaveCount(1);
  await assignee.selectOption({index:0});
  await page.getByRole("button", { name: "Создать заявку", exact: true }).click();
  const detail = page.getByRole("region", { name:"Карточка заявки" });
  await expect(detail.getByRole("heading",{name:lead,exact:true})).toBeVisible();
  await expect(detail.getByRole("link",{name:`Контакт: ${contact}`})).toBeVisible();
  await detail.getByRole("combobox", {name:"Статус",exact:true}).selectOption("in_progress");
  await detail.getByRole("button",{name:"Сохранить заявку"}).click();
  await expect(detail.getByText("Новая → В работе",{exact:false})).toBeVisible();
  await detail.getByLabel("Комментарий",{exact:true}).fill("Проверено на вымышленных данных.");
  await detail.getByRole("button",{name:"Добавить комментарий"}).click();
  await expect(detail.getByText("Проверено на вымышленных данных.", {exact:false})).toBeVisible();
  await detail.getByLabel("Вложение заявки").setInputFiles({
    name:"fixture-crm.txt", mimeType:"text/plain", buffer:Buffer.from("Synthetic fixture only.", "utf8"),
  });
  await detail.getByRole("button",{name:"Добавить файл"}).click();
  const attachment = detail.getByRole("link",{name:"fixture-crm.txt"});
  await expect(attachment).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"),attachment.click()]);
  expect(download.suggestedFilename()).toBe("fixture-crm.txt");
  await page.getByRole("link",{name:"Канбан",exact:true}).click();
  await page.getByLabel(`Переместить ${lead}`,{exact:true}).selectOption("closed");
  await expect(page.getByRole("status").filter({hasText:"Статус сохранён: Закрыта."})).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(`Переместить ${lead}`,{exact:true})).toHaveValue("closed");
  await expect(detail).toContainText("В работе → Закрыта");
  await detail.getByRole("link",{name:`Контакт: ${contact}`}).click();
  await expect(page.getByRole("region",{name:"Карточка клиента"}).getByRole("link",{name:lead,exact:true})).toBeVisible();
  const isolated = await browser.newContext({baseURL});
  try {
    const other = await isolated.newPage();
    await stage3SignIn(other, "OTHER");
    await other.goto(`/app/contacts?search=${encodeURIComponent(contact)}`);
    await expect(other.getByText("Нет результатов.",{exact:true})).toBeVisible();
    await other.goto(`/app/leads?search=${encodeURIComponent(lead)}`);
    await expect(other.getByText("Нет результатов.",{exact:true})).toBeVisible();
  } finally { await isolated.close(); }
});

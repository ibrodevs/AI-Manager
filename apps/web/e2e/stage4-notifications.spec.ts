import { expect, test, type Page } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

async function createLead(page:Page, seed:string) {
  await page.goto("/app/contacts");
  await page.getByRole("link",{name:"Новый контакт"}).click();
  await page.getByLabel("Имя контакта").fill("Вымышленный контакт "+seed);
  await page.getByRole("textbox",{name:"Телефон",exact:true}).fill("+1202"+seed.padStart(7,"0"));
  await page.getByRole("button",{name:"Создать контакт",exact:true}).click();
  const person=page.getByRole("region",{name:"Карточка клиента"});
  await expect(person.getByRole("heading",{name:"Вымышленный контакт "+seed})).toBeVisible();
  await person.getByRole("link",{name:"Создать заявку"}).click();
  await page.getByLabel("Заголовок заявки").fill("Вымышленная заявка "+seed);
  await page.getByRole("button",{name:"Создать заявку",exact:true}).click();
  await expect(page.getByRole("region",{name:"Карточка заявки"}).getByRole("heading",{name:"Вымышленная заявка "+seed})).toBeVisible();
}

test("stage 4 worker delivers an in-app CRM notification and respects recipient opt-out", async ({page,context})=>{
  test.setTimeout(120_000);
  await stage4SignIn(page,"NOTIFICATIONS");
  await page.goto("/app/settings/notifications");
  await expect(page).toHaveURL(/\/app\/notifications$/);
  await expect(page.getByRole("heading",{name:"Уведомления",exact:true})).toBeVisible();
  await expect(page.getByText("Фоновая обработка: работает.",{exact:false})).toBeVisible({timeout:30000});
  await expect(page.getByText("Email, Telegram, SMS и Push пока не настроены.",{exact:false})).toBeVisible();
  await page.getByRole("combobox",{name:"Тип события"}).selectOption("lead.new");
  const label="Локальная рабочая заявка "+Date.now().toString().slice(-6);
  await page.getByLabel("Заголовок шаблона",{exact:true}).fill(label);
  await page.getByRole("button",{name:"Сохранить правило"}).click();
  await expect(page.getByText("Настройки сохранены.",{exact:true})).toBeVisible();
  const seed=String(Date.now()).slice(-6);
  const another=await context.newPage();
  await createLead(another,seed);
  await page.bringToFront();
  const feed=page.getByRole("region",{name:"Лента уведомлений"});
  await expect(feed.getByText(label,{exact:true})).toBeVisible({timeout:25000});
  await feed.getByText(label,{exact:true}).locator("xpath=ancestor::li").getByRole("button",{name:"Отметить прочитанным"}).click();
  await expect(feed.getByText(label,{exact:true}).locator("xpath=ancestor::li").getByText("Прочитано",{exact:true})).toBeVisible();
  await expect(page.getByRole("region",{name:"История уведомлений"}).getByText(/Новая заявка.*Сохранено в кабинете/).first()).toBeVisible();
  const personal=page.getByRole("form",{name:"Мои согласия на получение"});
  await personal.getByLabel("В кабинете",{exact:true}).uncheck();
  await personal.getByRole("button",{name:"Сохранить мои настройки"}).click();
  await expect(page.getByText("Настройки сохранены.",{exact:true})).toBeVisible();
  await createLead(another,String(Number(seed)+1));
  await page.bringToFront();
  const worker=page.getByText("Фоновая обработка: работает.",{exact:false});
  const lastSignal=await worker.innerText();
  await expect(worker).not.toHaveText(lastSignal,{timeout:15000});
  await expect(feed.getByText(label,{exact:true})).toHaveCount(1);
  await another.close();
});

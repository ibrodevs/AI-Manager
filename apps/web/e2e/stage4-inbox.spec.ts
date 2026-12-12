import { expect, test } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

test("Stage 4 Inbox: roles, reply appears without reload, files, CRM and reassignment", async ({page,browser,baseURL})=>{
  test.setTimeout(150000);
  const first=await browser.newContext({baseURL,acceptDownloads:true});
  const second=await browser.newContext({baseURL,acceptDownloads:true});
  const neighbor=await browser.newContext({baseURL});
  const staff=await first.newPage();
  const replacement=await second.newPage();
  const other=await neighbor.newPage();
  const client="Синтетический клиент Inbox";
  const body=`Ответ вымышленному посетителю ${Date.now().toString(36)}`;
  try{
    await stage4SignIn(page,"INBOX");
    await page.goto("/app/inbox");
    const list=page.getByRole("region",{name:"Список диалогов"});
    await list.getByRole("button").filter({hasText:client}).click();
    const adminDetail=page.getByRole("region",{name:"Открытый диалог"});
    await expect(adminDetail.getByRole("list",{name:"История переписки"})).toContainText("Проверочное сообщение Inbox");
    await adminDetail.getByRole("combobox",{name:"Новый ответственный"}).selectOption({label:"Синтетика INBOX_STAFF"});
    await adminDetail.getByRole("button",{name:"Назначить ответственного"}).click();
    await expect(adminDetail.getByLabel("Текущий статус")).toHaveText("У оператора");

    await stage4SignIn(staff,"INBOX_STAFF");
    await staff.goto("/app/inbox");
    await staff.getByRole("region",{name:"Список диалогов"}).getByRole("button").filter({hasText:client}).click();
    const staffDetail=staff.getByRole("region",{name:"Открытый диалог"});
    await staffDetail.getByLabel("Ручной ответ").fill(body);
    await staffDetail.getByLabel("Вложения ответа").setInputFiles({
      name:"inbox-stage4.txt",mimeType:"text/plain",buffer:Buffer.from("Synthetic Inbox evidence."),
    });
    await staffDetail.getByRole("button",{name:"Ответить клиенту"}).click();
    const sent=staffDetail.getByRole("listitem").filter({hasText:body});
    await expect(sent.getByLabel("Статус доставки")).toHaveText("Сохранено в кабинете");
    // Browser remains on the existing admin page; polling, not reload.
    await expect(adminDetail.getByRole("list",{name:"История переписки"})).toContainText(body,{timeout:15000});
    const file=sent.getByRole("link",{name:"inbox-stage4.txt"});
    const href=await file.getAttribute("href");
    const [download]=await Promise.all([staff.waitForEvent("download"),file.click()]);
    expect(download.suggestedFilename()).toBe("inbox-stage4.txt");
    const stream=await download.createReadStream();const chunks=[];
    for await(const part of stream!)chunks.push(part as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe("Synthetic Inbox evidence.");

    await staffDetail.getByRole("button",{name:"Создать заявку"}).click();
    await expect(staffDetail.getByRole("link",{name:"Открыть заявку"})).toBeVisible();
    await staffDetail.getByRole("combobox",{name:"Новый ответственный"}).selectOption({label:"Синтетика INBOX_STAFF2"});
    await staffDetail.getByRole("button",{name:"Передать диалог"}).click();
    await expect(staffDetail).toHaveCount(0,{timeout:15000});
    expect((await staff.request.get(href!)).status()).toBe(404);

    await stage4SignIn(replacement,"INBOX_STAFF2");
    await replacement.goto("/app/inbox");
    await replacement.getByRole("region",{name:"Список диалогов"}).getByRole("button").filter({hasText:client}).click();
    const newDetail=replacement.getByRole("region",{name:"Открытый диалог"});
    await expect(newDetail.getByRole("list",{name:"История переписки"})).toContainText(body);
    expect((await replacement.request.get(href!)).status()).toBe(200);
    await newDetail.getByRole("button",{name:"Закрыть диалог"}).click();
    await expect(newDetail.getByLabel("Текущий статус")).toHaveText("Архив");
    await newDetail.getByRole("button",{name:"Открыть заново"}).click();
    await expect(newDetail.getByLabel("Текущий статус")).toHaveText("У оператора");

    await stage4SignIn(other,"OTHER");
    await other.goto("/app/inbox");
    await other.getByLabel("Поиск диалогов").fill(client);
    await other.getByRole("button",{name:"Найти диалоги"}).click();
    await expect(other.getByText("Подходящих диалогов нет.")).toBeVisible();
  }finally{await first.close();await second.close();await neighbor.close();}
});

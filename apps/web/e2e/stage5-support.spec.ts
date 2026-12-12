import {expect,test} from "@playwright/test";
import {stage5SignIn} from "./stage5-fixture";

test("Stage 5 support: scoped case, audited staff reply, private download, close and reopen",async({page,browser,baseURL})=>{
  test.setTimeout(180000);
  const staffCtx=await browser.newContext({baseURL,acceptDownloads:true});
  const otherCtx=await browser.newContext({baseURL,viewport:{width:390,height:844}});
  const staff=await staffCtx.newPage();
  const other=await otherCtx.newPage();
  const suffix=Date.now().toString(36);
  const topic=`Вымышленная поддержка ${suffix}`;
  const answer=`Проверенный ответ поддержки ${suffix}`;
  try{
    await stage5SignIn(page,"SUPPORT_CLIENT");
    await page.goto("/app/support");
    await page.getByRole("button",{name:"Новое обращение",exact:true}).click();
    const create=page.getByRole("form",{name:"Новое обращение"});
    await create.getByLabel("Тема обращения").fill(topic);
    await create.getByRole("combobox",{name:"Категория"}).selectOption("technical");
    await create.getByRole("combobox",{name:"Приоритет"}).selectOption("high");
    await create.getByLabel("Описание обращения").fill("Синтетическая история для проверки кабинета.");
    await create.getByLabel("Файлы обращения").setInputFiles({
      name:"support-fixture.txt",mimeType:"text/plain",buffer:Buffer.from("Synthetic support attachment.", "utf8"),
    });
    await create.getByRole("checkbox",{name:/Согласен передать/}).check();
    await create.getByRole("button",{name:"Создать обращение"}).click();
    const client=page.getByRole("region",{name:"Карточка обращения"});
    await expect(client.getByRole("heading",{name:topic,exact:true})).toBeVisible();
    const id=new URL(page.url()).searchParams.get("open");
    expect(id).toMatch(/^[a-f0-9-]{36}$/);

    await stage5SignIn(staff,"SUPPORT_STAFF");
    await staff.goto("/platform/support");
    const queue=staff.getByRole("region",{name:"Список обращений"});
    await expect(queue.getByText(topic,{exact:true})).toHaveCount(0);
    await queue.getByRole("button",{name:new RegExp(`Тикет ${id!.slice(0,8)}`)}).click();
    await staff.getByLabel("Цель доступа к тикету").fill("Проверка синтетического обращения");
    await staff.getByRole("button",{name:"Открыть тикет",exact:true}).click();
    const card=staff.getByRole("region",{name:"Карточка обращения"});
    await expect(card.getByRole("heading",{name:topic,exact:true})).toBeVisible();
    const [download]=await Promise.all([staff.waitForEvent("download"),
      card.getByRole("button",{name:"support-fixture.txt",exact:true}).click()]);
    expect(download.suggestedFilename()).toBe("support-fixture.txt");
    const stream=await download.createReadStream();const chunks=[];
    for await(const chunk of stream!)chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe("Synthetic support attachment.");

    await card.getByLabel("Ответ специалиста").fill(answer);
    await card.getByRole("button",{name:"Отправить сообщение",exact:true}).click();
    await expect(card.getByRole("list",{name:"Переписка в обращении"})).toContainText(answer);
    await page.bringToFront();
    await expect(client.getByRole("list",{name:"Переписка в обращении"})).toContainText(answer,{timeout:15000});
    await expect(client.getByText(/Специалист:/)).toBeVisible();
    await client.getByRole("button",{name:"Закрыть обращение",exact:true}).click();
    await expect(client.getByLabel("Статус обращения")).toHaveText("Закрыто");
    await page.reload();
    await expect(client.getByLabel("Статус обращения")).toHaveText("Закрыто");
    await client.getByRole("button",{name:"Открыть обращение заново",exact:true}).click();
    await expect(client.getByLabel("Статус обращения")).toHaveText("Ожидает поддержки");

    await stage5SignIn(other,"SUPPORT_OTHER");
    await other.goto(`/app/support?open=${id}`);
    await expect(other.getByRole("region",{name:"Карточка обращения"})).toHaveCount(0);
    await expect(other.getByText(topic,{exact:true})).toHaveCount(0);
    await other.getByRole("link",{name:"Справочные материалы"}).click();
    await expect(other.getByRole("heading",{name:"Какие файлы можно приложить"})).toBeVisible();
    await other.goto("/app/support/status");
    await expect(other.getByRole("listitem").filter({hasText:"Внешние провайдеры"})).toContainText("Не проверено");
    expect(await other.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  }finally{await staffCtx.close();await otherCtx.close();}
});

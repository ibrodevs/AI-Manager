import { expect,test } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";
test.use({actionTimeout:25000});
test("Platform moderation: owner submits, moderator returns, owner fixes and resubmits, independent department denied",async({page,browser,baseURL})=>{
  test.setTimeout(180000);const reviewer=await browser.newContext({baseURL});const denied=await browser.newContext({baseURL});
  try{
    await stage5SignIn(page,"MOD_COMPANY");await page.goto("/app/moderation");
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByTestId("moderation-state")).toHaveText("Черновик");
    await page.getByRole("button",{name:"Начать подготовку"}).click();
    await expect(page.getByTestId("moderation-state")).toHaveText("Готовится к проверке");
    await page.getByRole("button",{name:"Отправить на проверку"}).click();await expect(page.getByTestId("moderation-state")).toHaveText("На модерации");
    const m=await reviewer.newPage();await stage5SignIn(m,"MODERATOR");await m.goto("/platform/moderation");
    await m.getByLabel("Основание внутреннего доступа").fill("Moderation fixture 501");
    await m.getByRole("button",{name:"Открыть очередь модерации"}).click();
    const lab=m.getByRole("button",{name:/Stage 5 Moderation Lab/});await lab.click();
    await expect(m.getByRole("region",{name:"Материалы проверки"})).toContainText("Синтетическая услуга");
    await m.getByLabel("Комментарий собственнику").fill("Уточните рабочий контакт в анкете.");
    await m.getByRole("button",{name:"Записать решение"}).click();await expect(m.getByTestId("moderation-state")).toHaveText("Требуются исправления");
    await page.getByRole("button",{name:"Обновить решение"}).click();
    await expect(page.getByRole("region",{name:"История модерации"})).toContainText("Уточните рабочий контакт");
    await page.getByLabel("Рабочий email компании").fill("updated.moderation@example.invalid");await page.getByLabel("Что исправлено").fill("Рабочий контакт заменён на адрес тестовой компании.");
    await page.getByRole("button",{name:"Сохранить исправление"}).click();await page.getByRole("button",{name:"Отправить повторно"}).click();
    await expect(page.getByTestId("moderation-state")).toHaveText("На модерации");
    await m.getByRole("button",{name:"Открыть очередь модерации"}).click();await lab.click();
    await expect(m.getByRole("region",{name:"Материалы проверки"})).toContainText("updated.moderation@example.invalid");
    for(const box of await m.getByRole("checkbox").all())await box.check();
    await m.getByRole("region",{name:"Материалы проверки"}).getByRole("combobox",{name:"Решение",exact:true}).selectOption("approved");await m.getByLabel("Комментарий собственнику").fill("Проверены сведения и опубликованная версия базы знаний.");
    await m.getByRole("button",{name:"Записать решение"}).click();await expect(m.getByTestId("moderation-state")).toHaveText("Одобрено");
    await page.reload();await expect(page.getByTestId("moderation-state")).toHaveText("Одобрено");
    const hist=page.getByRole("region",{name:"История модерации"});await expect(hist).toContainText("заменён");await expect(hist).toContainText("Проверены сведения");await expect(hist).toContainText("внешняя доставка не подтверждена");
    const x=await denied.newPage();await stage5SignIn(x,"MOD_DENIED");
    const status=await x.evaluate(async()=> (await fetch("/api/platform-management/moderation/queue/",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reason:"Sales department check"})})).status);
    expect(status).toBe(403);
  }finally{await Promise.allSettled([reviewer.close(),denied.close()]);}
});

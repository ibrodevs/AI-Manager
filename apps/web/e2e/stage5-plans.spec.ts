import { expect,test } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";

test("platform owner assigns an actual cap and a tenant can edit but not create a second branch",async({page,browser,baseURL})=>{
  test.setTimeout(210_000);
  await stage5SignIn(page,"PLATFORM");
  await page.goto("/platform/plans");
  await expect(page.getByRole("main")).toHaveCount(1);
  const manager=page.getByRole("region",{name:"Назначение тарифа"});
  await expect(manager.getByLabel("Компания",{exact:true})).toBeVisible();
  const name=process.env.E2E_S5_PLANS_COMPANY_NAME;
  const picker=manager.getByLabel("Компания",{exact:true});
  if(name)await picker.selectOption({label:name});
  else {
    const candidate=picker.locator("option").filter({hasText:/\bPLANS\b/i});
    await expect(candidate).toHaveCount(1,{timeout:25000});
    await picker.selectOption(await candidate.getAttribute("value")??"");
  }
  await manager.getByLabel("Версия для назначения").selectOption({label:"Старт · v1"});
  await manager.getByLabel("Активировать доступ").check();
  await manager.getByLabel("Основание назначения").fill("Ручная активация синтетической компании");
  await manager.getByRole("button",{name:"Сохранить назначение"}).click();
  await expect(manager.getByText("Доступ активен.",{exact:true})).toBeVisible();
  await expect(manager.getByRole("list",{name:"История назначения"})).toContainText("Активирован");

  const context=await browser.newContext({baseURL,viewport:{width:390,height:844}});
  const tenant=await context.newPage();
  try {
    await stage5SignIn(tenant,"PLANS");
    await tenant.goto("/app/settings/branches");
    await tenant.getByRole("button",{name:"Новый филиал",exact:true}).click();
    await tenant.getByLabel("Название филиала",{exact:true}).fill("Вымышленный первый филиал");
    await tenant.getByRole("button",{name:"Создать филиал",exact:true}).click();
    await expect(tenant.getByRole("heading",{name:"Вымышленный первый филиал",exact:true})).toBeVisible({timeout:20_000});
    await tenant.getByRole("button",{name:"Новый филиал",exact:true}).click();
    await tenant.getByLabel("Название филиала",{exact:true}).fill("Вымышленный сверх лимита");
    await tenant.getByRole("button",{name:"Создать филиал",exact:true}).click();
    await expect(tenant.getByText("Достигнут лимит тарифа.",{exact:true})).toBeVisible();
    await expect(tenant.getByRole("heading",{name:"Вымышленный сверх лимита"})).toHaveCount(0);
    await tenant.getByRole("button",{name:"Скрыть форму",exact:true}).click();
    await tenant.getByRole("button",{name:"Изменить филиал",exact:true}).click();
    await tenant.getByLabel("Название филиала",{exact:true}).fill("Разрешённое редактирование");
    await tenant.getByRole("button",{name:"Сохранить филиал",exact:true}).click();
    await expect(tenant.getByRole("heading",{name:"Разрешённое редактирование",exact:true})).toBeVisible({timeout:20_000});
    await tenant.goto("/app/billing");
    await expect(tenant.getByRole("heading",{name:"Тариф и лимиты"})).toBeVisible();
    await expect(tenant.getByText("Лимит достигнут",{exact:true})).toBeVisible();
    expect(await tenant.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);

    await manager.getByLabel("Активировать доступ").uncheck();
    await manager.getByLabel("Основание назначения").fill("Ручное отключение синтетического доступа");
    await manager.getByRole("button",{name:"Сохранить назначение"}).click();
    await expect(manager.getByText("Доступ не активен.",{exact:true})).toBeVisible();
    await tenant.reload();
    await expect(tenant.getByText("Доступ отключён или период закончился",{exact:false})).toBeVisible();
  } finally { await context.close(); }
});

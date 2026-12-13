import { test, expect } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

test("official provider settings show unverified state without exposing credentials",async({page})=>{
  await stage4SignIn(page,"CHANNELS");
  await page.goto("/app/integrations/channels");
  await expect(page.getByRole("heading",{name:"Официальные каналы сообщений"})).toBeVisible();
  const channels=["Telegram","WhatsApp Business","Instagram Direct","Facebook Messenger","ВКонтакте"];
  for(const name of channels){
    const section=page.locator("section").filter({has:page.getByRole("heading",{name,exact:true})});
    await expect(section.getByText("Не подключён",{exact:true})).toBeVisible();
    await expect(section.getByText("Исходящая доставка не подтверждена и не разрешена.")).toBeVisible();
  }
  const tg=page.locator("section").filter({has:page.getByRole("heading",{name:"Telegram",exact:true})});
  await tg.getByRole("button",{name:"Настроить"}).click();
  await expect(tg.getByLabel("Токен официального API")).toHaveAttribute("type","password");
  await expect(tg.getByLabel("Токен официального API")).toHaveValue("");
  await expect(tg.getByLabel("Webhook secret Telegram")).toHaveValue("");
});

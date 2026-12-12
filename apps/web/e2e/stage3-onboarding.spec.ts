import { expect, test } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";

test("Django owner resumes onboarding, publishes real knowledge and submits for moderation without AI", async ({ page }) => {
  test.setTimeout(150_000);
  await stage3SignIn(page,"ONBOARDING");
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/onboarding\/1$/);
  // The company is real but initially missing a saved contact. The wizard
  // shows an exact missing business field rather than a generic disabled state.
  await expect(page.getByRole("region",{name:"Недостающие данные"})).toContainText("Рабочий телефон или email компании");
  for (const [field,value] of [["Страна (код ISO)","KG"],["Рабочий телефон","+996555000031"]]) {
    await page.getByLabel(field,{exact:true}).fill(value);
  }
  await page.getByRole("button",{name:"Сохранить и продолжить"}).click();
  await expect(page).toHaveURL(/\/onboarding\/2$/);

  await page.goto("/account");
  await page.getByRole("button",{name:"Выйти на всех устройствах"}).click();
  await expect(page).toHaveURL(/\/login$/);
  await stage3SignIn(page,"ONBOARDING");
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/onboarding\/2$/);
  await page.getByRole("button",{name:"Назад",exact:true}).click();
  await expect(page.getByLabel("Рабочий телефон",{exact:true})).toHaveValue("+996555000031");
  await expect(page.getByRole("region",{name:"Недостающие данные"})).toHaveCount(0);

  await page.goto("/onboarding/12");
  await expect(page.getByRole("button",{name:"Отправить на модерацию"})).toBeDisabled();
  await expect(page.getByText("Опубликуйте проверенную версию базы знаний",{exact:false})).toBeVisible();
  await page.goto("/onboarding/8");
  await page.getByRole("link",{name:"Проверить и опубликовать данные"}).click();
  await expect(page).toHaveURL(/\/app\/knowledge/);
  await expect(page.getByRole("button",{name:"Опубликовать",exact:true})).toBeEnabled();
  await page.getByRole("button",{name:"Опубликовать",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Опубликовать",exact:true}).click();
  await expect(page.getByText(/Опубликовано v\d+/)).toBeVisible();

  await page.goto("/app/assistant");
  await page.getByRole("link",{name:"Открыть конфигурацию будущего ассистента"}).click();
  await expect(page).toHaveURL(/\/onboarding\/9$/);
  await expect(page.getByText("AI не подключён.",{exact:false})).toBeVisible();
  await page.getByLabel("Имя ассистента",{exact:true}).fill("Помощник тестового профиля");
  await page.getByLabel("Режим работы",{exact:true}).selectOption("consultation");
  await page.getByLabel("Приветствие",{exact:true}).fill("Здравствуйте! Я виртуальный ассистент компании S3 ONBOARDING — синтетика.");
  await page.getByRole("button",{name:"Подставить темы из отраслевого шаблона"}).click();
  await page.getByLabel("Передача человеку",{exact:true}).fill("Если вопрос неясен, предложить связаться с дежурным сотрудником.");
  await page.getByRole("button",{name:"Сохранить и продолжить"}).click();
  await expect(page).toHaveURL(/\/onboarding\/10$/);
  await page.getByRole("button",{name:"Сохранить и продолжить"}).click();
  await expect(page).toHaveURL(/\/onboarding\/11$/);
  await expect(page.getByText("Обязательные данные заполнены.",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Далее",exact:true}).click();
  await page.getByRole("button",{name:"Отправить на модерацию",exact:true}).click();
  await expect(page.getByText("Отправлено на ручную модерацию.",{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText("Отправлено на ручную модерацию.",{exact:true})).toBeVisible();
  await expect(page.getByRole("progressbar",{name:"Готовность: 100%"})).toHaveAttribute("value","100");
});

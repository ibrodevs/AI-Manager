import { expect, test } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";

test("owner saves a private versioned policy draft; stale updates and other roles are denied", async ({page,browser,baseURL}) => {
  test.setTimeout(120_000);
  await stage5SignIn(page,"PLATFORM");
  await page.goto("/platform");
  await page.getByRole("link",{name:"Черновики политик"}).click();
  const current = await page.request.get("/api/platform-management/policy-drafts");
  expect(current.ok()).toBe(true);
  const { version } = await current.json();
  await expect(page.getByText(`Версия черновика: ${version}`, {exact:true})).toBeVisible();
  const stale=await page.context().newPage();
  await stale.goto("/platform/policy-drafts");
  await expect(stale.getByText(`Версия черновика: ${version}`, {exact:true})).toBeVisible();
  await page.getByLabel("Публичный текст").fill("Учебный текст политики.");
  await page.getByLabel("Текст согласия").fill("Учебный черновик согласия.");
  await page.getByLabel("Предлагаемый срок хранения данных, дней").fill("90");
  await page.getByLabel("Причина изменения").fill("Вымышленный сценарий проверки");
  await page.getByRole("button",{name:"Сохранить черновик"}).click();
  await expect(page.getByRole("status")).toHaveText("Черновик сохранён.");
  await page.reload();
  await expect(page.getByLabel("Публичный текст")).toHaveValue("Учебный текст политики.");
  await expect(page.getByLabel("Предлагаемый срок хранения данных, дней")).toHaveValue("90");
  await expect(page.getByLabel("Предлагаемый срок хранения записей, дней")).toHaveValue("");
  await stale.getByLabel("Причина изменения").fill("Старая версия проверки");
  await stale.getByRole("button",{name:"Сохранить черновик"}).click();
  await expect(stale.getByRole("region",{name:"Черновики политик"}).getByRole("alert")).toContainText("Есть новая версия.");
  await stale.getByRole("button",{name:"Загрузить актуальный черновик"}).click();
  await expect(stale.getByText(`Версия черновика: ${version + 1}`, {exact:true})).toBeVisible();

  const other=await browser.newContext({baseURL});
  try {
    const denied=await other.newPage();
    await stage5SignIn(denied,"MOD_DENIED");
    expect((await denied.request.get("/api/platform-management/policy-drafts")).status()).toBe(403);
    await denied.goto("/platform/policy-drafts");
    await expect(denied.getByRole("heading",{name:"Черновики политик"})).toHaveCount(0);
    await expect(denied.getByRole("link",{name:"Черновики политик"})).toHaveCount(0);
  } finally {
    await other.close();
  }
});

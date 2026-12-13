import { test, expect, type Page } from "@playwright/test";
import { stage4SignIn } from "./stage4-fixture";

async function exportJournal(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Экспорт истории", exact: true }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("phone-journal.json");
  const stream = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const part of stream) chunks.push(part);
  const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(Object.keys(payload).sort()).toEqual(["maxRecords","records"]);
  expect(payload.maxRecords).toBe(1000);
  return payload.records;
}

test("stage 4 phone: real journal and private audio for a synthetic missed call",async({page})=>{
  test.setTimeout(120_000);
  await page.setViewportSize({width:360,height:780});
  await stage4SignIn(page, "PHONE");
  await page.goto("/app/calls");
  await expect(page.getByRole("heading",{name:"Звонки",exact:true})).toBeVisible();
  await page.getByRole("combobox",{name:"Исход",exact:true}).selectOption("missed");
  await page.getByRole("button",{name:"Найти звонки"}).click();
  const open=page.getByRole("button",{name:"Открыть звонок +12025550126",exact:true});
  await open.click();
  const detail=page.getByRole("region",{name:"Карточка звонка"});
  await expect(detail).toContainText("Синтетический сценарий");
  await expect(detail).toContainText("Пропущен");
  await expect(detail).toContainText("human.missed");
  await expect(detail.getByRole("link",{name:"Обратный звонок",exact:true})).toHaveCount(1);
  const note="Тестовый комментарий "+Date.now();
  await detail.getByLabel("Комментарий к звонку").fill(note);
  await detail.getByRole("button",{name:"Добавить комментарий"}).click();
  await expect(detail.getByText(note,{exact:false})).toBeVisible();
  await detail.getByRole("button",{name:"Создать задачу на обратный звонок"}).click();
  await expect(page.getByRole("status").filter({hasText:"Задача сохранена в CRM"})).toBeVisible();
  await expect(detail.getByRole("link",{name:"Обратный звонок",exact:true})).toHaveCount(1);
  const download=detail.getByRole("link",{name:"Скачать запись"});
  const mediaUrl=await download.getAttribute("href");
  expect(mediaUrl).toBeTruthy();
  const response=await page.request.get(mediaUrl!);
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect((await response.body()).subarray(0,4).toString()).toBe("RIFF");
  await page.reload();
  await open.click();
  await expect(detail.getByText(note,{exact:false})).toBeVisible();

  // PRE-18.2-008/009: reflect saved values, not just a transient success message.
  const tags=detail.getByLabel("Метки",{exact:true});
  const save=detail.getByRole("button",{name:"Сохранить метки"});
  const good=detail.getByRole("button",{name:"Хороший звонок"});
  const bad=detail.getByRole("button",{name:"Проблемный звонок"});
  const clear=detail.getByRole("button",{name:"Снять оценку"});
  await tags.fill("Срочно, Проверка");
  await save.click();
  await expect(page.getByRole("status").filter({hasText:"Метки сохранены"})).toBeVisible();
  await good.click();
  await expect(good).toHaveAttribute("aria-pressed","true");
  await page.reload();
  await open.click();
  await expect(tags).toHaveValue("Срочно, Проверка");
  await expect(good).toHaveAttribute("aria-pressed","true");
  await bad.click();
  await expect(bad).toHaveAttribute("aria-pressed","true");
  await expect(good).toHaveAttribute("aria-pressed","false");
  await page.reload();
  await open.click();
  await expect(bad).toHaveAttribute("aria-pressed","true");
  await expect(detail).toContainText("Оценка качества: Проблемный звонок");
  await expect(tags).toHaveValue("Срочно, Проверка");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  // PRE-18.3-007: export the last *applied* filters, not all calls or unsubmitted edits.
  const direction=page.getByRole("combobox",{name:"Направление",exact:true});
  const find=page.getByRole("button",{name:"Найти звонки"});
  await direction.selectOption("outbound");
  await find.click();
  await expect(page.getByText("Нет звонков по этим условиям.")).toBeVisible();
  await direction.selectOption("inbound");
  await expect(page.getByText(/Чтобы учесть изменения/)).toBeVisible();
  expect(await exportJournal(page)).toEqual([]);
  const historyExport=page.getByRole("region",{name:"Выгрузка звонков"});
  await expect(historyExport).toContainText("В JSON нет записей");
  await expect(historyExport.getByRole("button",{name:"Скачать следующую часть"})).toHaveCount(0);
  await find.click();
  await expect(open).toBeVisible();
  await expect(historyExport.getByRole("status")).toHaveCount(0);
  const records=await exportJournal(page);
  await expect(historyExport).toContainText("Это последняя часть.");
  await expect(historyExport.getByRole("button",{name:"Скачать следующую часть"})).toHaveCount(0);
  expect(records).toEqual([expect.objectContaining({caller:"+12025550126",direction:"inbound",
    disposition:"missed",rating:-1,flags:["Срочно","Проверка"]})]);

  await open.click();
  await tags.fill("");
  await save.click();
  await expect(page.getByRole("status").filter({hasText:"Метки сохранены"})).toBeVisible();
  await clear.click();
  await expect(clear).toBeDisabled();
  await expect(detail).toContainText("Оценка качества: Без оценки");
  await page.reload();
  await open.click();
  await expect(tags).toHaveValue("");
  await expect(clear).toBeDisabled();
  await expect(detail).toContainText("Оценка качества: Без оценки");
  expect(await exportJournal(page)).toEqual([expect.objectContaining({id:records[0].id,flags:[],rating:null})]);
});

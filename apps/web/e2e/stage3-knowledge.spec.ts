import { test, expect } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";
import { serviceWorkbook } from "./service-workbook";

test("Django: author edits questionnaire and publishes only allowed knowledge", async ({page,context,request})=>{
  await stage3SignIn(page,"KNOWLEDGE");
  const backend=process.env.E2E_DJANGO_URL??"http://127.0.0.1:8000/api/v1";
  const token=(await context.cookies()).find(c=>c.name==="all_django_session")?.value;
  expect(Boolean(token)).toBeTruthy();
  const headers={Authorization:`Bearer ${token}`};
  const root=`${backend}/business/knowledge`;
  const initial=await request.get(`${backend}/read/getQuestionnaire/`, {headers});
  expect(initial.ok()).toBeTruthy();
  const current=await initial.json();
  if(!current.services.length){
    const result=await request.post(`${backend}/commands/upsertServices/`,{headers,data:{args:[[{name:"Осмотр",priceType:"exact",priceMin:10000,durationMin:30}]]}});
    expect(result.ok()).toBeTruthy();
  }
  if(current.faq.length<10){
    const result=await request.post(`${backend}/commands/upsertFaq/`,{headers,data:{args:[Array.from({length:10},(_,i)=>({question:`Учебный вопрос ${i}`,shortAnswer:`Краткий ответ ${i}`,longAnswer:`Подробный ответ ${i}`}))]}});
    expect(result.ok()).toBeTruthy();
  }
  const fields={"company.name":"Синтетическая мастерская","company.name_stress":"мАстерская","company.description":"Черновая справка","company.sphere":"autoservice",
    "branch.address":"Тестовый адрес","branch.hours":{mon:[["09:00","17:00"]]},"branch.phones":["+996555900123"],"payment.methods":["Карта"],
    "stop.never_promise":["Точная дата"],"stop.topics":["Персональные сведения"],"stop.reply":"Уточню у сотрудника",
    "handoff.who":"Сотруднику","handoff.when":"По запросу","handoff.how":"callback","handoff.no_answer":"Оставим заявку",
    "style.greeting":"Здравствуйте!","style.languages":["ru"],"client.required":["Имя"]};
  expect((await request.post(`${root}/questionnaire/`,{headers,data:{fields}})).ok()).toBeTruthy();
  await page.goto("/app/knowledge");
  const description=page.locator('[id="f-company.description"]');
  await expect(async()=>{
    await description.fill(""); await description.fill("Редакция из браузера");
    await expect.poll(async()=> (await (await request.get(`${root}/questionnaire/`,{headers})).json()).fields["company.description"],{timeout:2500}).toBe("Редакция из браузера");
  }).toPass({timeout:15000});
  await page.reload();
  await expect(description).toHaveValue("Редакция из браузера");
  expect((await request.post(`${backend}/commands/upsertStaff/`,{headers,data:{args:[[{name:"Синтетический диспетчер",hours:{mon:[["09:00","17:00"]]}}]]}})).ok()).toBeTruthy();
  await page.goto("/app/knowledge?block=4");
  const transfer=page.getByText("Синтетический диспетчер · выключена",{exact:true});
  await transfer.click();
  await page.getByLabel("Разрешить перевод звонков").check();
  await page.getByLabel("Номер для переадресации").fill("+996555900134");
  await page.getByRole("button",{name:/добавить рабочие часы/}).nth(3).click();
  await page.getByRole("button",{name:"Сохранить переадресацию"}).click();
  await expect(page.getByText("Переадресация сохранена в черновике.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Синтетический диспетчер · разрешена",{exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Каталог и документы"}).click();
  await page.getByLabel("Название записи").fill("Прошедшая учебная акция");
  await page.getByLabel("Вид записи").selectOption("promotion");
  await page.getByLabel("Начало акции").fill("2020-02-01");
  await page.getByLabel("Окончание акции").fill("2020-02-02");
  await page.getByLabel("Содержание").fill("Не включать в ответ после окончания");
  await page.getByLabel("Разрешить для опубликованной базы").check();
  await page.getByRole("button",{name:"Сохранить запись"}).click();
  await expect(page.getByRole("heading",{name:"Прошедшая учебная акция"})).toBeVisible();
  await page.getByLabel("Файл базы знаний").setInputFiles({name:"guidance.txt",mimeType:"text/plain",buffer:Buffer.from("Разрешённая справка о графике")});
  await page.getByRole("button",{name:"Извлечь и открыть предпросмотр"}).click();
  await expect(page.getByText("Разрешённая справка о графике",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Сохранить документ в черновик"}).click();
  await expect.poll(async()=> (await (await request.get(`${root}/entries/`,{headers})).json()).items?.some((v:{sourceName:string})=>v.sourceName==="guidance.txt")).toBe(true);
  await page.reload();
  const doc=page.getByRole("article").filter({hasText:"guidance.txt"});
  await expect(doc).toBeVisible();
  await doc.getByRole("button",{name:"Редактировать"}).click();
  await page.getByLabel("Разрешить для опубликованной базы").check();
  await page.getByRole("button",{name:"Сохранить запись"}).click();
  await expect(doc).toContainText("Разрешена для следующей публикации");
  expect((await request.get(`${root}/published/`,{headers})).status()).toBe(404);
  await page.getByRole("link",{name:"Анкета и публикация"}).click();
  await page.getByRole("button",{name:"Опубликовать",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Опубликовать",exact:true}).click();
  await expect.poll(async()=> (await request.get(`${root}/published/`,{headers})).status()).toBe(200);
  const published=await (await request.get(`${root}/published/`,{headers})).json();
  expect(published.knowledge.entries).toHaveLength(1);
  expect(published.knowledge.entries[0].body).toBe("Разрешённая справка о графике");
  expect(published.fields["company.description"]).toBe("Редакция из браузера");
  expect(published.staffTransfer).toHaveLength(1);
  expect(published.staffTransfer[0].hours).toEqual({thu:[["09:00","18:00"]]});
  expect(JSON.stringify(published.knowledge.fragments)).not.toContain("Не включать");

  // Only a fresh loopback CI database with the restricted allmanager_worker
  // can accept a file. A queued API reply is not successful text extraction.
  if (process.env.STAGE3_SYNTHETIC_ONLY === "1" && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(page.url()).hostname)) {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/app/knowledge/library");
    const kbFile = page.getByLabel("Файл базы знаний");
    const enqueue = page.getByRole("button", { name: "Загрузить в фоновую очередь" });
    async function queue(name: string, mimeType: string, contents: string, final: string) {
      const row = page.getByRole("article").filter({ hasText: name });
      await kbFile.setInputFiles({ name, mimeType, buffer: Buffer.from(contents) });
      await enqueue.click();
      await expect(row.getByTestId("kb-file-state")).toContainText("Файл в очереди");
      await expect(row.getByRole("button", { name: "Редактировать" })).toHaveCount(0);
      await expect(row.getByText("Текст записи", { exact: true })).toHaveCount(0);
      await expect(enqueue).toBeDisabled();
      const refresh = row.getByRole("button", { name: "Обновить статус файла" });
      await expect(async () => {
        if (await refresh.isVisible()) await refresh.click();
        await expect(row.getByTestId("kb-file-state")).toContainText(final, { timeout: 800 });
      }).toPass({ timeout: 25_000 });
      await expect(row).toContainText("Не разрешена для ассистента");
      await expect(row).toHaveCount(1);
      return row;
    }
    const queued = await queue("pm-kb.txt", "text/plain", "Справка для проверки очереди", "Текст готов");
    await expect(queued.getByRole("button", { name: "Редактировать" })).toBeEnabled();
    await queued.getByText("Текст записи", { exact: true }).click();
    await expect(queued.getByText("Справка для проверки очереди", { exact: true })).toBeVisible();
    const failed = await queue("pm-broken.pdf", "application/pdf", "Not a PDF", "Извлечь текст не удалось.");
    await expect(failed.getByRole("button", { name: "Редактировать" })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const publishedAfter = await (await request.get(root + "/published/", { headers })).json();
    expect(publishedAfter.knowledge.entries).toEqual(published.knowledge.entries);
    await context.addCookies([{ url: new URL(page.url()).origin, name: "locale", value: "ky" }]);
    await page.reload();
    await expect(queued.getByTestId("kb-file-state")).toContainText("Текст даяр");
    await expect(failed.getByTestId("kb-file-state")).toContainText("Текстти чыгаруу мүмкүн болгон жок.");
    await expect(page.getByRole("button", { name: "Фондук иштетүүгө жөнөтүү" })).toBeDisabled();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test("Django: background service imports require a mapped preview and distinct confirmation at 360px", async ({page,context,request,baseURL}) => {
  test.setTimeout(200_000);
  test.skip(process.env.STAGE3_SYNTHETIC_ONLY !== "1", "Only in the fresh PostgreSQL worker suite.");
  const backend = process.env.E2E_DJANGO_URL ?? "http://127.0.0.1:8000/api/v1";
  if (!baseURL || ![baseURL, backend].every(url => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))) {
    throw new Error("An isolated loopback fixture is required.");
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await stage3SignIn(page, "KNOWLEDGE");
  const session = (await context.cookies()).find(c => c.name === "all_django_session");
  if (!session) throw new Error("Missing test session.");
  const headers = { Authorization: "Bearer " + session.value };
  const base = backend + "/business/knowledge";
  const services = async () => {
    const response = await request.get(backend + "/read/getQuestionnaire/", { headers });
    expect(response.status()).toBe(200);
    return (await response.json()).services as { name: string; priceMin: number; durationMin: number|null }[];
  };
  const list = async () => (await (await request.get(base + "/services/imports/", { headers })).json()).items;
  const live = async () => {
    const response = await request.get(base + "/published/", { headers });
    return response.status() === 404 ? null : (await response.json()).services;
  };
  const compact = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const initial = await services();
  const published = await live();
  expect(await list()).toEqual([]);
  await page.goto("/app/knowledge/library");
  const main = page.getByRole("main");
  await expect(main).toHaveCount(1);
  const panel = main.getByRole("region", { name: "Фоновый импорт услуг из CSV и XLSX" });
  const source = "\uFEFFМинуты;Цена;Услуга;Примечание\n75;12,50;CSV Синтетика;НЕ_ПОКАЗЫВАТЬ_001\n;0;CSV Бесплатно;\n";
  const file = panel.getByLabel("Файл с новыми услугами");
  const name = panel.getByLabel("Столбец с названием услуги");
  const price = panel.getByLabel("Столбец с ценой");
  const duration = panel.getByLabel("Минуты (необязательно)");
  const check = panel.getByRole("button", { name: "Проверить услуги и цены" });
  const submit = panel.getByRole("button", { name: "Отправить импорт в очередь" });
  const readColumns = async (text: string) => {
    await file.setInputFiles({ name: "new-services.csv", mimeType: "text/csv", buffer: Buffer.from(text) });
    await panel.getByRole("button", { name: "Прочитать заголовки таблицы" }).click();
    await name.selectOption("2");
    await price.selectOption("1");
    await duration.selectOption("0");
  };
  const toggle = panel.getByRole("button", { name: "Фоновый импорт услуг из CSV и XLSX" });
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(main).toHaveCount(1);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toContainText("не заказывали фоновый импорт");
    const close = panel.getByRole("button", { name: "Закрыть фоновый импорт и очистить форму" });
    await close.focus();
    await page.keyboard.press("Tab");
    await expect(file).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();
    if (width === 1440) await page.keyboard.press("Enter");
  }
  await readColumns(source);
  await price.selectOption("2");
  await expect(check).toBeDisabled();
  await expect(panel.getByRole("alert")).toContainText("разные столбцы");
  await price.selectOption("1");
  await check.click();
  const review = panel.getByRole("list", { name: "Услуги до импорта" });
  await expect(review).toContainText("12,50 KGS");
  await expect(review).toContainText("0,00 KGS");
  await expect(review).toContainText("75 мин");
  await expect(panel).not.toContainText("НЕ_ПОКАЗЫВАТЬ_001");
  await expect(submit).toBeDisabled();
  const consent = panel.getByRole("checkbox");
  await consent.focus();
  await page.keyboard.press("Space");
  await expect(submit).toBeEnabled();
  await duration.selectOption("");
  await expect(submit).toHaveCount(0);
  await expect(review).toHaveCount(0);
  await duration.selectOption("0");
  await check.click();
  await expect(submit).toBeDisabled();
  await compact();
  expect(await services()).toEqual(initial);
  expect(await list()).toEqual([]);

  await panel.getByRole("checkbox").check();
  await submit.click();
  const job = panel.getByRole("article");
  await expect(job.getByRole("heading")).toHaveText("Импорт в очереди");
  await expect(submit).toHaveCount(0);
  await expect(file).toHaveValue("");
  await expect(async () => {
    await job.getByRole("button", { name: "Проверить статус импорта" }).click();
    await expect(job.getByRole("heading")).toHaveText("Услуги добавлены", { timeout: 1300 });
  }).toPass({ timeout: 30000, intervals: [500, 1000, 2000] });
  await expect(job).toContainText("Добавлено услуг: 2.");
  await expect(job.getByRole("button", { name: "Отменить импорт" })).toHaveCount(0);
  const created = await services();
  expect(created).toHaveLength(initial.length + 2);
  expect(created.find(x => x.name === "CSV Синтетика")).toMatchObject({ priceMin: 1250, durationMin: 75 });
  expect(created.find(x => x.name === "CSV Бесплатно")).toMatchObject({ priceMin: 0 });
  expect(await live()).toEqual(published);

  await readColumns(source.replace("12,50", "999"));
  await check.click();
  await expect(panel.getByRole("alert")).toContainText("уже есть в каталоге");
  await expect(submit).toHaveCount(0);
  expect(await list()).toHaveLength(1);
  expect(await services()).toEqual(created);
  await compact();

  await test.step("Only a checked, visible, values-only XLSX is eligible for confirmation", async () => {
    const choose = (buffer: Buffer) => file.setInputFiles({ name: "services.xlsx", buffer,
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const read = panel.getByRole("button", { name: "Прочитать заголовки таблицы" });
    let uploads = 0;
    const observe = (req: import("@playwright/test").Request) => { if (req.headers()["next-action"]) uploads++; };
    page.on("request", observe);
    await choose(Buffer.alloc(1_048_577));
    await expect(panel.getByRole("alert")).toContainText("больше 1 МиБ");
    await expect(read).toBeDisabled();
    expect(uploads).toBe(0);
    page.off("request", observe);

    for (const kind of ["formula", "hidden"] as const) {
      await choose(serviceWorkbook(kind));
      await read.click();
      await expect(panel.getByRole("alert")).toContainText("Эта книга XLSX не подходит");
      await expect(name).toHaveCount(0);
      await expect(submit).toHaveCount(0);
    }
    await choose(serviceWorkbook("plain"));
    await read.click();
    await expect(panel).not.toContainText("XLSX Мастерская");
    await expect(price.getByRole("option", { name: "1. Цена" })).toHaveCount(1);
    await name.selectOption("2");
    await price.selectOption("0");
    await duration.selectOption("1");
    await check.click();
    await expect(review).toContainText("XLSX Мастерская");
    await expect(review).toContainText("23,45 KGS");
    await expect(review).toContainText("30 мин");
    await expect(submit).toBeDisabled();
    await compact();
    expect(await list()).toHaveLength(1);
    expect(await services()).toEqual(created);
    await consent.check();
    await submit.click();
    const latest = panel.getByRole("article").first();
    await expect(latest.getByRole("heading")).toHaveText("Импорт в очереди");
    await expect(async () => {
      await latest.getByRole("button", { name: "Проверить статус импорта" }).click();
      await expect(latest.getByRole("heading")).toHaveText("Услуги добавлены", { timeout: 1300 });
    }).toPass({ timeout: 30000, intervals: [500, 1000, 2000] });
    const all = await services();
    expect(all).toHaveLength(created.length + 1);
    expect(all.find(x => x.name === "XLSX Мастерская")).toMatchObject({ priceMin: 2345, durationMin: 30 });
    expect(await list()).toHaveLength(2);
    expect(await live()).toEqual(published);
  });

  await context.addCookies([{ url: new URL(page.url()).origin, name: "locale", value: "ky" }]);
  await page.reload();
  await page.getByRole("button", { name: "Кызматтарды CSV жана XLSX файлдарынан фондо импорттоо" }).click();
  await expect(page.getByRole("heading", { name: "Кызматтар кошулду" })).toHaveCount(2);
  await expect(page.getByText(/XLSX файлы 1 МиБдан/)).toBeVisible();
  await compact();
});

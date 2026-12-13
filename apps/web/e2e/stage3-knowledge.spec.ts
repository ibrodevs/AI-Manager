import { test, expect } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";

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

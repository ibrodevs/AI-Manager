import { inflateRawSync } from "node:zlib";
import { expect, test, type Download, type Page } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";

const DAY="2024-11-06";

async function read(download: Download) {
  const stream=await download.createReadStream();
  const parts:Buffer[]=[];
  for await (const chunk of stream!) parts.push(chunk);
  return Buffer.concat(parts);
}
function sheet(data:Buffer) {
  const end=data.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
  if(end < 0)throw Error("XLSX central directory missing.");
  const entries=data.readUInt16LE(end+10);
  let offset=data.readUInt32LE(end+16);
  for(let i=0;i<entries;i++){
    if(data.readUInt32LE(offset)!==0x02014b50)throw Error("Invalid workbook archive.");
    const n=data.readUInt16LE(offset+28), ex=data.readUInt16LE(offset+30), comment=data.readUInt16LE(offset+32);
    const name=data.toString("utf8",offset+46,offset+46+n);
    if(name==="xl/worksheets/sheet1.xml"){
      const method=data.readUInt16LE(offset+10), size=data.readUInt32LE(offset+20);
      const local=data.readUInt32LE(offset+42);
      const start=local+30+data.readUInt16LE(local+26)+data.readUInt16LE(local+28);
      const body=data.subarray(start,start+size);
      return (method===8?inflateRawSync(body):body).toString("utf8");
    }
    offset+=46+n+ex+comment;
  }
  throw Error("Report sheet missing.");
}
const metric=(page:Page,report:string,title:string)=>page.getByRole("table",{name:report,exact:true})
  .getByRole("row").filter({has:page.getByText(title,{exact:true})}).getByRole("cell").first();

test("Stage 5: analytics totals and binary exports match on a narrow real browser",async({page,browser,baseURL})=>{
  test.setTimeout(210_000); // cold Next dev + two independent UI sign-ins
  await page.setViewportSize({width:390,height:844});
  await stage5SignIn(page,"ANALYTICS");
  await page.goto("/app/analytics");
  const apply=page.getByRole("button",{name:"Применить фильтры"});
  await page.getByLabel("Дата с",{exact:true}).fill(DAY);
  await page.getByLabel("Дата по",{exact:true}).fill(DAY);
  await apply.click();
  await expect(metric(page,"Звонки","Всего звонков")).toHaveText("3");
  await expect(metric(page,"Заявки","Всего заявок")).toHaveText("4");
  await expect(metric(page,"Чаты","Всего диалогов")).toHaveText("2");
  await expect(metric(page,"Отчёт для поликлиники","Всего талонов")).toHaveText("1");
  await expect(metric(page,"Показатели неподключённых источников","Оплаченная выручка")).toHaveText("Недоступно до подключения");

  await page.locator('select[name="branch"]').selectOption({label:"Аналитика Север"},{timeout:20_000});
  await apply.click();
  await expect(metric(page,"Звонки","Всего звонков")).toHaveText("2");
  await expect(metric(page,"Заявки","Всего заявок")).toHaveText("3");
  await expect(metric(page,"Чаты","Всего диалогов")).toHaveText("1");
  await expect(metric(page,"Заявки","Конверсия обращений в заявки")).toHaveText("66.7");
  await expect(metric(page,"Чаты","Среднее время первого ответа оператора")).toHaveText("300");
  await expect(metric(page,"Записи на приём","Записей на приём")).toHaveText("3");
  const select=page.locator('select[name="employee"]');
  const options=await select.locator("option").evaluateAll(rows=>rows.map(x=>({label:(x as HTMLOptionElement).label,value:(x as HTMLOptionElement).value})));
  const fixture=options.find(row=>/\bANALYTICS_STAFF\b/i.test(row.label))||options.find(row=>row.label==="North employee");
  expect(fixture?.value,"Synthetic north analyst staff label").toBeTruthy();
  await select.selectOption(fixture!.value,{timeout:20_000});
  await apply.click();
  await expect(metric(page,"Звонки","Всего звонков")).toHaveText("2");
  await expect(metric(page,"Записи на приём","Записей на приём")).toHaveText("1");
  await page.reload();
  await expect(page.getByLabel("Дата с",{exact:true})).toHaveValue(DAY);
  await expect(select).toHaveValue(fixture!.value);
  await expect(page.getByRole("img",{name:"График числа звонков, заявок и чатов по дням"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);

  const csvWait=page.waitForEvent("download");
  await page.getByRole("link",{name:"Скачать CSV"}).click();
  const csv=(await read(await csvWait)).toString("utf8");
  expect(csv).toContain("Звонки,Всего звонков,2,шт.");
  expect(csv).toContain("Заявки,Всего заявок,3,шт.");
  expect(csv).toContain("Записи на приём,Записей на приём,1,шт.");
  expect(csv).toContain("Оплаченная выручка,Недоступно до подключения");
  const xlsxWait=page.waitForEvent("download");
  await page.getByRole("link",{name:"Скачать XLSX"}).click();
  const xlsx=sheet(await read(await xlsxWait));
  const cells=(label:string)=>xlsx.split("</row>").find(row=>row.includes(`>${label}</t>`));
  expect(cells("Всего звонков")).toContain("<v>2</v>");
  expect(cells("Всего заявок")).toContain("<v>3</v>");
  expect(cells("Записей на приём")).toContain("<v>1</v>");
  expect(cells("Оплаченная выручка")).toContain("Недоступно до подключения");
  const savedUrl=page.url();
  const outsider=await browser.newContext({baseURL});
  try{
    const other=await outsider.newPage();
    await stage5SignIn(other,"ANALYTICS_OTHER");
    await other.goto(savedUrl);
    await expect(other.getByRole("alert").filter({hasText:"Филиал не найден."})).toBeVisible();
  }finally{await outsider.close();}
});

test("Stage 5: private report queue, explicit file hand-off and cancellation at 360px", async ({ page, browser, context, baseURL }) => {
  test.skip(process.env.STAGE5_SYNTHETIC_ONLY !== "1", "Only in the synthetic database with a separate worker.");
  test.setTimeout(200_000);
  if (!baseURL || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)) {
    throw new Error("Background reports require an isolated loopback origin.");
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await stage5SignIn(page, "ANALYTICS");
  const root = "/api/platform-management/analytics/exports";
  const path = "/app/analytics?from=" + DAY + "&to=" + DAY;
  const urls: string[] = [];
  const panel = (target: Page) => target.getByRole("region", { name: "Фоновые отчёты" });
  const queue = panel(page);
  const compact = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  page.on("request", req => {
    const pathname = new URL(req.url()).pathname;
    if (pathname.startsWith(root)) urls.push(pathname);
  });
  await page.goto(path);
  await expect(metric(page, "Звонки", "Всего звонков")).toHaveText("3");
  expect(urls).toHaveLength(0);
  await queue.getByRole("button", { name: "Показать мои фоновые отчёты" }).click();
  await expect(queue).toContainText("За последние сутки вы не заказывали");
  await compact();

  // Django accepts the request, but the response is lost. Retry must recover
  // the original job, not create a second background export.
  let originalId = "";
  let originalKey = "";
  await page.route("**" + root, async route => {
    originalKey = route.request().postDataJSON().requestId;
    const accepted = await route.fetch();
    expect(accepted.status()).toBe(202);
    const job = await accepted.json();
    expect(job.status).toBe("queued");
    originalId = job.id;
    await route.abort();
  }, { times: 1 });
  const prepare = queue.getByRole("button", { name: "Подготовить CSV" });
  await prepare.click();
  await expect(queue.getByRole("alert")).toContainText("Не удалось подтвердить");
  const retried = page.waitForResponse(res => res.url().endsWith(root) && res.request().method() === "POST");
  await prepare.click();
  const repeat = await retried;
  expect(repeat.request().postDataJSON().requestId).toBe(originalKey);
  expect((await repeat.json()).id).toBe(originalId);
  await queue.getByRole("button", { name: "Подготовить XLSX" }).click();

  const csv = queue.getByRole("article").filter({ hasText: "CSV · " });
  const xlsx = queue.getByRole("article").filter({ hasText: "XLSX · " });
  for (const row of [csv, xlsx]) {
    await expect(row).toHaveCount(1);
    await expect(async () => {
      await row.getByRole("button", { name: "Проверить статус" }).click();
      await expect(row.getByRole("button", { name: /^Загрузить / })).toBeVisible({ timeout: 1200 });
    }).toPass({ timeout: 30_000, intervals: [500, 1000, 2000] });
  }
  expect(urls.filter(url => url.endsWith("/file"))).toHaveLength(0);
  await compact();
  for (const [row, format] of [[csv, "csv"], [xlsx, "xlsx"]] as const) {
    const ready = page.waitForEvent("download");
    const delivered = page.waitForResponse(res => res.url().endsWith("/file"));
    await row.getByRole("button", { name: /^Загрузить / }).click();
    const download = await ready;
    expect(download.suggestedFilename()).toBe("all-manager-analytics." + format);
    expect((await delivered).headers()["cache-control"]).toContain("no-store");
    const bytes = await read(download);
    if (format === "csv") {
      const text = bytes.toString("utf8");
      expect(text).toContain("Звонки,Всего звонков,3,шт.");
      expect(text).toContain("Заявки,Всего заявок,4,шт.");
    } else {
      const xml = sheet(bytes);
      expect(xml.split("</row>").find(x => x.includes(">Всего звонков</t>"))).toContain("<v>3</v>");
      expect(xml.split("</row>").find(x => x.includes(">Всего заявок</t>"))).toContain("<v>4</v>");
    }
  }
  expect(urls.filter(url => url.endsWith("/file"))).toHaveLength(2);

  const peer = await browser.newContext({ baseURL });
  const staff = await browser.newContext({ baseURL });
  try {
    const other = await peer.newPage();
    const limited = await staff.newPage();
    await stage5SignIn(other, "ANALYTICS_OTHER");
    await other.goto(path);
    const ownList = other.waitForResponse(res => res.url().endsWith(root));
    await panel(other).getByRole("button", { name: "Показать мои фоновые отчёты" }).click();
    const response = await ownList;
    expect(response.status()).toBe(200);
    expect((await response.json()).items).toEqual([]);
    const scope = response.request().headers()["x-report-scope"]!;
    const url = root + "/" + originalId;
    expect(await other.evaluate(async ({ url, scope }) => {
      const headers = { "X-Report-Scope": scope };
      return [(await fetch(url, { headers })).status, (await fetch(url + "/file", { headers })).status];
    }, { url, scope })).toEqual([404, 404]);
    await stage5SignIn(limited, "ANALYTICS_STAFF");
    expect(await limited.evaluate(async url => (await fetch(url)).status, root)).toBe(403);
  } finally { await peer.close(); await staff.close(); }

  const stale = await context.newPage();
  await stale.goto(path);
  await panel(stale).getByRole("button", { name: "Показать мои фоновые отчёты" }).click();
  await expect(panel(stale).getByRole("button", { name: "Загрузить CSV" })).toBeVisible();
  await csv.getByRole("button", { name: "Удалить файл" }).click();
  const discarded = page.waitForResponse(res => res.url().endsWith("/" + originalId) && res.request().method() === "DELETE");
  await csv.getByRole("button", { name: "Подтвердить удаление" }).click();
  expect((await discarded).status()).toBe(204);
  await expect(queue.getByRole("status")).toContainText("Файл больше недоступен");
  const gone = stale.waitForResponse(res => res.url().endsWith("/file"));
  await panel(stale).getByRole("button", { name: "Загрузить CSV" }).click();
  expect((await gone).status()).toBe(410);
  await expect(panel(stale).getByRole("alert")).toContainText("отчёт отменён");
  await expect(panel(stale).getByRole("article")).toHaveCount(0);
  await stale.close();

  await context.addCookies([{ url: new URL(page.url()).origin, name: "locale", value: "ky" }]);
  await page.reload();
  await page.getByRole("button", { name: "Фондук отчётторумду көрсөтүү" }).click();
  const ky = page.getByRole("region", { name: "Фондук отчёттор" });
  await expect(ky).toContainText("CSV · Жокко чыгарылды");
  await expect(ky.getByRole("article")).toHaveCount(2);
  await compact();
  await context.clearCookies({ name: "all_django_session" });
  await ky.getByRole("button", { name: "XLSX жүктөп алуу" }).click();
  await expect(ky.getByRole("alert")).toContainText("Сессия аяктады");
  await expect(ky.getByRole("article")).toHaveCount(0);
  await expect(ky.getByRole("button", { name: "CSV даярдоо" })).toBeDisabled();
});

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

import { expect,test } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";

test("stage 3: ordinary mobile CRM and calendar routes keep navigation and controls inside the viewport", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await stage3SignIn(page,"OTHER");
  for (const [path,label] of [["/app/contacts","Контакты"],["/app/leads","Заявки"],["/app/calendar","Календарь"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading",{name:label,exact:true}).first()).toBeVisible();
    // Tables can be scrolled inside their own region; the entire document should not overflow.
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  }
});

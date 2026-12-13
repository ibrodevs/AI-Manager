import { expect,test } from "@playwright/test";
test("read-only public routes and request form remain usable at a real mobile width",async({page})=>{
  test.setTimeout(90000);await page.setViewportSize({width:390,height:844});
  for(const path of ["/","/features","/industries","/pricing","/demo","/try","/security","/faq","/contacts","/blog","/legal/privacy"]){
    const response=await page.goto(path,{waitUntil:"domcontentloaded"});expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading",{level:1}).first()).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
    if(path==="/contacts"||path==="/demo"||path==="/try"){
       await expect(page.locator("form").first()).toBeVisible();
       expect(await page.locator("form").first().evaluate(x=>x.getBoundingClientRect().width<=window.innerWidth)).toBe(true);
    }
  }
});

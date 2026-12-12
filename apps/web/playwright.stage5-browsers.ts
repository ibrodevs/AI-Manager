import {defineConfig} from "@playwright/test";
const baseURL=process.env.E2E_URL;
if(!baseURL||process.env.STAGE5_SYNTHETIC_ONLY!=="1")throw new Error("An explicitly selected synthetic Stage 5 site is required.");
export default defineConfig({testDir:"./e2e",testMatch:"stage5-layout.spec.ts",workers:1,retries:0,reporter:"list",
 use:{baseURL,viewport:{width:390,height:844},trace:"off"},
 projects:[
   {name:"chromium",use:{browserName:"chromium",launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined}}},
   {name:"firefox",use:{browserName:"firefox",launchOptions:{executablePath:process.env.E2E_S5_FIREFOX_EXEC||undefined}}},
   {name:"webkit",use:{browserName:"webkit"}},
 ]});

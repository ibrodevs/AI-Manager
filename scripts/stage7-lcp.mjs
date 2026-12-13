// A repeatable technical LCP observation, not a production SLA or proof about mobile hardware.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require=createRequire(new URL("../apps/web/package.json",import.meta.url));
const {chromium}=require("@playwright/test");
const origin=new URL(process.env.STAGE7_LOCAL_WEB || "http://127.0.0.1:3000");
if(origin.protocol!=="http:"||!["127.0.0.1","localhost"].includes(origin.hostname))throw Error("Use a local synthetic candidate; no external load.");
const binary=process.env.STAGE7_CHROME_BIN || process.env.CHROME_BIN || "/usr/bin/google-chrome";
const product=execFileSync(binary,["--version"],{encoding:"utf8"}).trim();
const browser=await chromium.launch({executablePath:binary,headless:true});
try {
  const values=[];
  for(let n=0;n<7;n++){
    const context=await browser.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
    try{
      await context.addInitScript(()=>{globalThis.__allLcp=null;new PerformanceObserver(list=>{
        for(const item of list.getEntries())globalThis.__allLcp=item.startTime;
      }).observe({type:"largest-contentful-paint",buffered:true});});
      const page=await context.newPage();const net=await context.newCDPSession(page);
      await net.send("Network.enable");await net.send("Network.setCacheDisabled",{cacheDisabled:true});
      await net.send("Network.emulateNetworkConditions",{offline:false,latency:150,downloadThroughput:1600000/8,uploadThroughput:750000/8,connectionType:"cellular4g"});
      await net.send("Emulation.setCPUThrottlingRate",{rate:4});
      const response=await page.goto(origin.href,{waitUntil:"load",timeout:60000});assert.equal(response.status(),200);
      await page.locator("h1").waitFor();await page.evaluate(()=>document.fonts.ready);
      await page.waitForFunction(()=>Number.isFinite(globalThis.__allLcp)&&globalThis.__allLcp>0);
      await page.waitForTimeout(1250);
      const {lcp,overflow}=await page.evaluate(()=>({lcp:globalThis.__allLcp,overflow:document.documentElement.scrollWidth-innerWidth}));
      assert(overflow<=2&&lcp>0);values.push(Math.round(lcp));
    } finally {await context.close();}
  }
  const sorted=[...values].sort((a,b)=>a-b), p75=sorted[Math.ceil(0.75*sorted.length)-1];
  console.log("LCP_REPORT "+JSON.stringify({product,origin:"local synthetic candidate",page:"/",viewport:"360x800 CSS px",runs:values.length,samplesMs:values,p75Ms:p75,thresholdMs:2500,underTarget:p75<=2500,scope:"warm application; cold browser/cache each run; 4x CPU; 150 ms RTT, 1.6 Mbps down, 0.75 Mbps up; lab observation only"}));
} finally {await browser.close();}

// Public, read-only compatibility checks through actual installed browsers' W3C drivers.
// This script only navigates local, explicitly started services; it stores neither cookies nor page content.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
const base = new URL(process.env.STAGE7_LOCAL_WEB || "http://127.0.0.1:3000");
if (base.protocol !== "http:" || !["127.0.0.1","localhost"].includes(base.hostname)) throw Error("Only a local isolated candidate is accepted.");
const ports = { chrome: 4447, edge: 4448, firefox: 4449, safari: 4450 };
const EDGE_HEADED = process.env.STAGE7_EDGE_HEADED === "1";
const versionNumber = value => String(value).match(/\b\d+\.\d+\.\d+\.\d+\b/)?.[0];
const triplet = value => versionNumber(value)?.split(".").slice(0, 3).join(".");
const versionText = (command, args = ["--version"]) => execFileSync(command, args, { encoding: "utf8", timeout: 10000 }).trim().split(/\r?\n/, 1)[0];
async function assertUnused(port) {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen({ host: "127.0.0.1", port, exclusive: true }, resolve);
  });
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
}
const options={
  chrome:{binary:"chromedriver",dir:"CHROMEWEBDRIVER",caps:{browserName:"chrome","goog:chromeOptions":{args:["--headless=new","--disable-dev-shm-usage","--no-first-run"],mobileEmulation:{deviceMetrics:{width:360,height:800,pixelRatio:1,mobile:true,touch:true}}}},names:["chrome"]},
  edge:{binary:"msedgedriver",dir:"EDGEWEBDRIVER",caps:{browserName:"MicrosoftEdge","ms:edgeOptions":{args:[...(EDGE_HEADED ? [] : ["--headless=new"]),"--disable-dev-shm-usage","--no-first-run","--no-default-browser-check","--disable-background-networking","--disable-sync"],mobileEmulation:{deviceMetrics:{width:360,height:800,pixelRatio:1,mobile:true,touch:true}}}},names:["msedge","microsoftedge"]},
  firefox:{binary:"geckodriver",dir:"GECKOWEBDRIVER",caps:{browserName:"firefox","moz:firefoxOptions":{args:["-headless"]}},names:["firefox"]},
  safari:{binary:"/usr/bin/safaridriver",caps:{browserName:"safari"},names:["safari"]},
};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function requestDriver(endpoint,method,path,body,timeout=50000){
  const r=await fetch(endpoint+path,{method,headers:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(timeout)});
  const json=await r.json();if(!r.ok||json?.value?.error)throw Error("Native driver "+method+" "+path.split("/").at(-1)+" "+r.status+": "+String(json?.value?.error||"unknown")+" "+String(json?.value?.message||"").slice(0,280));return json.value;
}
async function until(check,ms=20000,guard=()=>{}){ const end=Date.now()+ms;let last=null;while(Date.now() < end){guard();try{last=await check();if(last)return last;}catch(e){last=e;}await pause(200);}guard();throw Error("Native browser condition timed out"+(last instanceof Error?": "+last.message:"")); }
const requireWeb = createRequire(new URL("../apps/web/package.json", import.meta.url));
const paths = ["/","/features","/pricing","/login","/demo","/demo/web","/contacts"];
async function checkRoutes(navigate,evaluate,mobile){
  const rows=[];
  for(const path of paths){
    await navigate(new URL(path,base).href);
    const info=await until(()=>evaluate(`const p=location.pathname,expected=${JSON.stringify(path)};if(location.origin!==${JSON.stringify(base.origin)}||p!==expected||document.readyState!=="complete")return false;
      const main=document.querySelector("h1")||(p==="/login"&&document.querySelector("form"));
      if(!main || main.getBoundingClientRect().height===0) return false;
      const n=p==="/demo/web"?document.querySelectorAll("select option").length:0;
      if(p==="/demo/web" && n<6)return false;
      return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,catalog:n};`));
    assert(info.overflow<=2,path+": document overflows "+info.overflow+" CSS pixels");
    if(mobile)assert.equal(info.width,360,"Expected real 360 CSS px viewport");
    rows.push({path,width:info.width,...(path==="/demo/web"?{roles:info.catalog}:{})});
  }
  return rows;
}
async function edgeFallback(exe,binaryProduct,driverProduct){
  const { chromium } = requireWeb("@playwright/test");
  const launchOptions={
    channel:"msedge", executablePath:exe, headless:!EDGE_HEADED, chromiumSandbox:true, timeout:30000,
    args:["--disable-background-networking","--disable-sync","--no-default-browser-check"],
  };
  const browser=await chromium.launch(launchOptions);
  try{
    const context=await browser.newContext({viewport:{width:360,height:800},screen:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
    const cdp=await browser.newBrowserCDPSession();
    const detail=await cdp.send("Browser.getVersion");
    const browserVersion=browser.version();
    assert(versionNumber(binaryProduct),"Could not attest installed Edge release");
    assert.equal(versionNumber(browserVersion),versionNumber(binaryProduct),"Playwright browser version differs from installed Microsoft Edge");
    assert.equal(versionNumber(detail.product),versionNumber(binaryProduct),"CDP version differs from installed Microsoft Edge");
    assert(/\bEdg\//.test(detail.userAgent),"The launched browser does not present the installed Edge brand");
    await context.route("**/*",async route=>{
      if(new URL(route.request().url()).origin===base.origin)await route.continue();
      else await route.abort();
    });
    const page=await context.newPage();
    const rows=await checkRoutes(url=>page.goto(url,{waitUntil:"load",timeout:45000}),script=>page.evaluate("(()=>{"+script+"})()"),true);
    const product=await page.evaluate(()=>({ua:navigator.userAgent,brands:navigator.userAgentData?.brands?.map(x=>x.brand)||[]}));
    assert(/\bEdg\//.test(product.ua)||product.brands.includes("Microsoft Edge"),"The document does not attest Microsoft Edge");
    console.log("NATIVE_BROWSER "+JSON.stringify({binaryProduct,driverProduct,product:"MicrosoftEdge",version:browserVersion,
      platform:process.platform,mode:"360 CSS-pixel mobile emulation in branded desktop browser",
      automation:"playwright-msedge-cdp (W3C startup failure; no failed page assertion was bypassed)",routes:rows}));
  }finally{await browser.close();}
}
for (const key of process.argv.slice(2)){
  assert(Object.hasOwn(options,key),"Unknown native browser");
  const o=structuredClone(options[key]);
  const port=ports[key];
  const endpoint="http://127.0.0.1:"+port;
  const call=(method,path,body,timeout)=>requestDriver(endpoint,method,path,body,timeout);
  // A Chromium binary may report WebDriver browserName=chrome. Verify the actual branded executable, then explicitly supply that same path.
  let binaryProduct, exe;
  if (key === "safari") {
    const app="/Applications/Safari.app/Contents/MacOS/Safari";assert(existsSync(app),"Apple Safari.app missing");
    binaryProduct="Safari.app "+versionText("/usr/bin/defaults",["read","/Applications/Safari.app/Contents/Info","CFBundleShortVersionString"]);
  } else {
    const command = {chrome:"google-chrome",edge:"microsoft-edge",firefox:"firefox"}[key];
    exe=execFileSync("which",[command],{encoding:"utf8"}).trim();
    binaryProduct=versionText(exe);
    const attest={chrome:/Google Chrome /i,edge:/Microsoft Edge /i,firefox:/Mozilla Firefox /i}[key];
    assert(attest.test(binaryProduct),"Installed binary is not "+key);
    o.caps[{chrome:"goog:chromeOptions",edge:"ms:edgeOptions",firefox:"moz:firefoxOptions"}[key]].binary=exe;
  }
  const maybe=o.dir&&process.env[o.dir]?join(process.env[o.dir],o.binary):"";
  const bin=maybe&&existsSync(maybe)?maybe:o.binary;
  const driverProduct=versionText(bin);
  const driverMark={chrome:/^ChromeDriver\b/i,edge:/^(?:MSEdgeDriver|Microsoft Edge WebDriver)\b/i,firefox:/^geckodriver\b/i,safari:/Safari/i}[key];
  assert(driverMark.test(driverProduct),"Installed driver is not the expected driver for "+key);
  if(key==="edge"){
    assert(triplet(binaryProduct) && triplet(driverProduct),"Could not attest Edge and WebDriver release versions");
    assert.equal(triplet(binaryProduct),triplet(driverProduct),"Edge and WebDriver release triplets differ");
  }
  console.log("NATIVE_BROWSER_PRECHECK "+JSON.stringify({key,binaryProduct,driverProduct,edgeHeaded:key==="edge"&&EDGE_HEADED}));
  await assertUnused(port);
  const args=key==="safari"?["-p",String(port)]:key==="firefox"?["--host","127.0.0.1","--port",String(port)]:["--port="+port];
  let profile, d, sid, closed, edgeSessionError;
  try{
    if(key==="edge"){
      profile=mkdtempSync(join(tmpdir(),"all-manager-edge-"));
      o.caps["ms:edgeOptions"].args.push("--user-data-dir="+profile);
    }
    let launchError=null;
    d=spawn(bin,args,{
      stdio:["ignore","ignore","inherit"],
      env:key==="edge"?{...process.env,MSEDGEDRIVER_TELEMETRY_OPTOUT:"1"}:process.env,
    });
    d.on("error",error=>{launchError=error;});
    closed=new Promise(resolve=>d.once("close",resolve));
    const running=()=>{
      if(launchError)throw launchError;
      if(!d.pid||d.exitCode!==null||d.signalCode!==null)
        throw Error("Native driver stopped before completing "+key+" (code "+d.exitCode+", signal "+d.signalCode+")");
    };
    await until(async()=>(await call("GET","/status",undefined,1500))?.ready===true,20000,running);
    running();
    let s;
    try{
      s=await call("POST","/session",{capabilities:{alwaysMatch:{...o.caps,pageLoadStrategy:"normal"}}});
    }catch(error){
      if(key!=="edge"||!(error instanceof Error)||!/^Native driver POST session 500: session not created\b/i.test(error.message))throw error;
      edgeSessionError=error;
    }
    if(s){
      sid=s.sessionId;
      running();
      assert(sid,"Missing native WebDriver session ID");
      const b=String(s.capabilities.browserName).toLowerCase();
      assert(o.names.includes(b),"Driver did not attest expected product: "+b);
      assert(s.capabilities.browserVersion,"Driver omitted the browser version");
      if(key==="edge")assert.equal(triplet(s.capabilities.browserVersion),triplet(binaryProduct),"Session Edge version is not the installed version");
      const sess="/session/"+sid;
      const evaluate=script=>call("POST",sess+"/execute/sync",{script,args:[]});
      if(key==="safari"||key==="firefox")await call("POST",sess+"/window/rect",{x:0,y:0,width:940,height:890});
      const rows=await checkRoutes(url=>call("POST",sess+"/url",{url}),evaluate,key==="chrome"||key==="edge");
      console.log("NATIVE_BROWSER "+JSON.stringify({binaryProduct,driverProduct,product:s.capabilities.browserName,version:s.capabilities.browserVersion,platform:s.capabilities.platformName,mode:key==="chrome"||key==="edge"?"360 CSS-pixel mobile emulation in branded desktop browser":"native desktop window",automation:"w3c-webdriver",routes:rows}));
    }
  }finally{
    if(sid)await call("DELETE","/session/"+sid,undefined,6000).catch(()=>{});
    if(d?.pid && d.exitCode===null && d.signalCode===null){
      d.kill("SIGTERM");
      await Promise.race([closed,pause(3500)]);
      if(d.exitCode===null && d.signalCode===null){
        d.kill("SIGKILL");
        await Promise.race([closed,pause(2000)]);
      }
    }
    if(profile)rmSync(profile,{recursive:true,force:true,maxRetries:2,retryDelay:150});
  }
  if(edgeSessionError){
    console.warn("Edge W3C session could not start; verifying the same installed Microsoft Edge channel directly.");
    try{await edgeFallback(exe,binaryProduct,driverProduct);}
    catch(fallbackError){throw new AggregateError([edgeSessionError,fallbackError],"Branded Microsoft Edge could not complete the native check");}
  }
}

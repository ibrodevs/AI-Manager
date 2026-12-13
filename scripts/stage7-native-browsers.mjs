// Public, read-only compatibility checks through actual installed browsers' W3C drivers.
// This script only navigates local, explicitly started services; it stores neither cookies nor page content.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
const base = new URL(process.env.STAGE7_LOCAL_WEB || "http://127.0.0.1:3000");
if (base.protocol !== "http:" || !["127.0.0.1","localhost"].includes(base.hostname)) throw Error("Only a local isolated candidate is accepted.");
const port = 4447;
const options={
  chrome:{binary:"chromedriver",dir:"CHROMEWEBDRIVER",caps:{browserName:"chrome","goog:chromeOptions":{args:["--headless=new","--disable-dev-shm-usage","--no-first-run"],mobileEmulation:{deviceMetrics:{width:360,height:800,pixelRatio:1,mobile:true,touch:true}}}},names:["chrome"]},
  edge:{binary:"msedgedriver",dir:"EDGEWEBDRIVER",caps:{browserName:"MicrosoftEdge","ms:edgeOptions":{args:["--headless=new","--disable-dev-shm-usage","--no-first-run"],mobileEmulation:{deviceMetrics:{width:360,height:800,pixelRatio:1,mobile:true,touch:true}}}},names:["msedge","microsoftedge"]},
  firefox:{binary:"geckodriver",dir:"GECKOWEBDRIVER",caps:{browserName:"firefox","moz:firefoxOptions":{args:["-headless"]}},names:["firefox"]},
  safari:{binary:"/usr/bin/safaridriver",caps:{browserName:"safari"},names:["safari"]},
};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const endpoint="http://127.0.0.1:"+port;
async function call(method,path,body){
  const r=await fetch(endpoint+path,{method,headers:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(50000)});
  const json=await r.json();if(!r.ok||json?.value?.error)throw Error("Native driver "+method+" "+path.split("/").at(-1)+" "+r.status+": "+String(json?.value?.error||"unknown")+" "+String(json?.value?.message||"").slice(0,280));return json.value;
}
async function until(check,ms=20000){ const end=Date.now()+ms;let last=null;while(Date.now() < end){try{last=await check();if(last)return last;}catch(e){last=e;}await pause(200);}throw Error("Native browser condition timed out"+(last instanceof Error?": "+last.message:"")); }
for (const key of process.argv.slice(2)){
  const o=options[key];assert(o,"Unknown native browser");
  // A Chromium binary may report WebDriver browserName=chrome. Verify the actual branded executable, then explicitly supply that same path.
  let binaryProduct;
  if (key === "safari") {
    const app="/Applications/Safari.app/Contents/MacOS/Safari";assert(existsSync(app),"Apple Safari.app missing");
    binaryProduct="Safari.app "+execFileSync("/usr/bin/defaults",["read","/Applications/Safari.app/Contents/Info","CFBundleShortVersionString"],{encoding:"utf8"}).trim();
  } else {
    const command = {chrome:"google-chrome",edge:"microsoft-edge",firefox:"firefox"}[key];
    const exe=execFileSync("which",[command],{encoding:"utf8"}).trim();
    binaryProduct=execFileSync(exe,["--version"],{encoding:"utf8"}).trim();
    const attest={chrome:/Google Chrome /i,edge:/Microsoft Edge /i,firefox:/Mozilla Firefox /i}[key];
    assert(attest.test(binaryProduct),"Installed binary is not "+key);
    o.caps[{chrome:"goog:chromeOptions",edge:"ms:edgeOptions",firefox:"moz:firefoxOptions"}[key]].binary=exe;
  }
  const maybe=o.dir&&process.env[o.dir]?join(process.env[o.dir],o.binary):"";
  const bin=maybe&&existsSync(maybe)?maybe:o.binary;
  const args=key==="safari"?["-p",String(port)]:key==="firefox"?["--host","127.0.0.1","--port",String(port)]:["--port="+port];
  let spawnError=null;const d=spawn(bin,args,{stdio:["ignore","ignore","inherit"]});d.on("error",e=>spawnError=e);
  let sid;const exit=new Promise(r=>d.once("exit",r));
  try{
    await until(async()=>{if(spawnError)throw spawnError;return (await call("GET","/status"))!=null;});
    const s=await call("POST","/session",{capabilities:{alwaysMatch:{...o.caps,pageLoadStrategy:"normal"}}});sid=s.sessionId;
    const b=String(s.capabilities.browserName).toLowerCase();assert(o.names.includes(b),"Driver did not attest expected product: "+b);assert(s.capabilities.browserVersion);
    const sess="/session/"+sid;
    const evaluate=script=>call("POST",sess+"/execute/sync",{script,args:[]});
    if(key==="safari"||key==="firefox")await call("POST",sess+"/window/rect",{x:0,y:0,width:940,height:890});
    const rows=[];
    for(const path of ["/","/features","/pricing","/login","/demo","/demo/web","/contacts"]){
      await call("POST",sess+"/url",{url:new URL(path,base).href});
      const info=await until(()=>evaluate(`const p=location.pathname,expected=${JSON.stringify(path)};if(p!==expected||document.readyState!=="complete")return false;
        const main=document.querySelector("h1")||(p==="/login"&&document.querySelector("form"));
        if(!main || main.getBoundingClientRect().height===0) return false;
        const n=p==="/demo/web"?document.querySelectorAll("select option").length:0;
        if(p==="/demo/web" && n<6)return false;
        return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,catalog:n};`));
      assert(info.overflow<=2,path+": document overflows "+info.overflow+" CSS pixels");
      if(key==="chrome"||key==="edge")assert.equal(info.width,360,"Expected real 360 CSS px viewport");
      rows.push({path,width:info.width,...(path==="/demo/web"?{roles:info.catalog}:{})});
    }
    console.log("NATIVE_BROWSER "+JSON.stringify({binaryProduct,product:s.capabilities.browserName,version:s.capabilities.browserVersion,platform:s.capabilities.platformName,mode:key==="chrome"||key==="edge"?"360 CSS-pixel mobile emulation in branded desktop browser":"native desktop window",routes:rows}));
  }finally{
    if(sid)await call("DELETE","/session/"+sid).catch(()=>{});
    d.kill();await Promise.race([exit,pause(2000)]);
  }
}

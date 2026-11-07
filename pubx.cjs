const { chromium } = require("playwright");
(async()=>{
 const b=await chromium.launch({headless:true});
 const c=await b.newContext({viewport:{width:1600,height:950},storageState:"/tmp/lv-state.json"});
 const p=await c.newPage();
 await p.goto("https://lovable.dev/projects/"+process.env.LV_PROJECT,{waitUntil:"domcontentloaded"});
 await p.waitForTimeout(15000);
 if(/login/.test(p.url())){console.log("SESSION_EXPIRED");await b.close();process.exit(2);}
 await p.evaluate(()=>{const s=[...document.querySelectorAll('span')].find(x=>x.textContent.trim()==="Publish");let e=s;while(e&&e.tagName!=="BUTTON")e=e.parentElement;e&&e.click();});
 await p.waitForTimeout(6000);
 const btn=p.getByRole("button",{name:/Publish changes/i}).first();
 if(await btn.count()){await btn.click({force:true});console.log("published");}else console.log("no publish-changes button");
 await p.waitForTimeout(25000);
 await b.close();
})();

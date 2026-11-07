const { chromium } = require("playwright");
(async()=>{
 const b=await chromium.launch({headless:true});
 const c=await b.newContext({viewport:{width:1440,height:900}});
 const p=await c.newPage();
 await p.goto("https://blackwhole.online/auth",{waitUntil:"domcontentloaded"});
 await p.waitForTimeout(6000);
 const inputs=await p.locator("input").evaluateAll(ns=>ns.map(n=>({t:n.type,ph:n.placeholder})));
 console.log("auth inputs:",JSON.stringify(inputs));
 const btns=await p.locator("button").evaluateAll(ns=>ns.map(n=>n.innerText.trim()).filter(Boolean).slice(0,10));
 console.log("buttons:",JSON.stringify(btns));
 console.log("url:",p.url());
 await p.screenshot({path:"/tmp/shots/auth.png"});
 await b.close();
})();

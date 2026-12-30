// Previously warmed installations can read a same-origin journal link offline.
// No claim about cold first visits, iOS retention policies, or actual iPad hardware.
const fs=require('node:fs'),assert=require('node:assert/strict'),{startSite,launch}=require('./engine.browser-tools.cjs');
const KEY='afterglow-town.itinerary.v1';let site,browser,ctx;
const tap=async(p,id)=>{const target=p.locator('dialog[open] button[data-action="'+id+'"]:visible').first();await (await target.count()?target:p.locator('button[data-action="'+id+'"]:visible').first()).tap();};
async function run(){
 if(!fs.existsSync(require('node:path').resolve(__dirname,'../sw.js')))throw Error('First build the offline cache with python tests/build-offline.py.');
 const E=await import('../engine.js'),S=await import('../share.js');site=await startSite();browser=await launch();
 ctx=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:834,height:1194},reducedMotion:'reduce'});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);const err=[];p.on('pageerror',e=>err.push(e.message));
 await p.goto(site.url.href);
 await p.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r?.active;},null,{timeout:18000});
 await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await tap(p,'start');await p.locator('#places [data-location=clinic]').tap();await p.locator('button[data-choice]').first().tap();await tap(p,'continue');
 const own=await p.evaluate(k=>localStorage.getItem(k),KEY);assert.equal(JSON.parse(own).moves.length,1);
 const keys=await p.evaluate(async()=>{let all=[];for(const n of await caches.keys()){const c=await caches.open(n);all.push(...(await c.keys()).map(r=>r.url));}return all;});
 assert(keys.some(k=>k.endsWith('/share.js')),'share decoder must be included in offline cache');
 let s=E.createGame(2);while(!s.finished)s=E.rest(s);
 const link=S.makeShareURL(s,site.url.href), end=E.describeEnding(s);
 await ctx.setOffline(true);
 // A real re-navigation (not just an already rendered modal); verify the
 // shell, script, art and journal are usable without a live network response.
 await p.goto(link);await p.reload();
 await p.locator('button[data-action=unseal]').waitFor();await tap(p,'unseal');
 assert.equal(await p.locator('#sheetTitle').innerText(),end.title);
 await tap(p,'journal');assert.equal(await p.locator('article.ledger-entry').count(),12);
 await tap(p,'ending');await tap(p,'postcard');await p.locator('#postcardResult img').waitFor();
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),KEY),own);
 await tap(p,'ending');await tap(p,'leave-letter');await tap(p,'start');await tap(p,'journal');
 assert.equal(await p.locator('article.ledger-entry').count(),1);assert.deepEqual(err,[]);
 console.log('PASS: cached game, read-only letter decoder, final art, 12-entry journal, local PNG and return to own saved journey all worked offline.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(ctx)await ctx.close();if(browser)await browser.close();if(site)await site.close();});

// Integration: replay reachable choice witnesses using visible controls only.
// No injected state to jump to a target, no in-page calls to the engine.
// Prepare: node tests/engine.reachability.mjs --json > /tmp/town-witness.json
// Run: node tests/engine.witness-browser.cjs /tmp/town-witness.json ipad
// Views: ipad, ipadportrait, phone, desktop. Requires local Node Playwright.
// Set CHROMIUM_PATH to your locally installed browser if needed.
const fs=require('node:fs'),assert=require('node:assert/strict'),{startSite,launch}=require('./engine.browser-tools.cjs');
const input=process.argv[2],view=process.argv[3]||'ipad';
if(!input)throw Error('Provide a JSON reachability report generated from this exact catalog version.');
const views={ipad:{viewport:{width:1194,height:834},deviceScaleFactor:2,isMobile:true,hasTouch:true},
  ipadportrait:{viewport:{width:834,height:1194},deviceScaleFactor:2,isMobile:true,hasTouch:true},
  phone:{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true},
  desktop:{viewport:{width:1440,height:900},deviceScaleFactor:1,isMobile:false,hasTouch:false}};
if(!(view in views))throw Error('unknown viewport');
const prefs=views[view];
const KEY='afterglow-town.itinerary.v1', report=JSON.parse(fs.readFileSync(input));
const remaining=new Set(Object.keys(report.branchWitness)),covered=new Set(),histories=[];
const candidates=Object.values(report.branchWitness).map(r=>JSON.parse(r.saved).moves);
while(remaining.size){
 // A deterministic greedy cover: each chosen journey covers at least one
 // previously unseen button; shorter witness wins a tie.
 let best=null,nBest=-1;
 for(const route of candidates){const n=route.filter(m=>m&&remaining.has(m.join('/'))).length;
   if(n>nBest||(n===nBest&&route.length<(best?.length??13))){best=route;nBest=n;}}
 if(!best||!nBest)throw Error('invalid coverage input');
 histories.push(best);for(const m of best)if(m)remaining.delete(m.join('/'));
}
let browser,site,currentRoute=-1,currentMove=-1,lastTitle='',keyText='';
let visibleReceipts=0,replaysChecked=0,resumed=0;
const urls=new Set(),errors=[];
const touch=(el)=>prefs.hasTouch?el.tap():el.click();
async function control(page,id){const el=page.locator('button[data-action="'+id+'"]:visible').first();await touch(el);}
async function run(){
 const story=await import('../story.js'),engine=await import('../engine.js');
 const catalog=new Map(story.EVENTS.map(e=>[e.id,e]));
 const authored=story.EVENTS.flatMap(e=>e.choices.map(c=>e.id+'/'+c.id));
 assert.deepEqual([...new Set(Object.keys(report.branchWitness))].sort(),[...new Set(authored)].sort(),'reachability report must cover current whole catalog');
 site=await startSite();const base=site.url.href;browser=await launch();
 for(let r=0;r<histories.length;r++){
   currentRoute=r;const moves=histories[r];const context=await browser.newContext({...prefs,locale:'zh-CN',reducedMotion:'reduce'});
   try{
    const page=await context.newPage();page.setDefaultTimeout(7000);page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(req.url().startsWith('http'))urls.add(new URL(req.url()).origin);});
    await page.goto(base);await control(page,'start');let currentRaw=await page.evaluate(k=>localStorage.getItem(k),KEY);
    assert.equal(JSON.parse(currentRaw).moves.length,0,'fresh opening');let reference=engine.deserialize(currentRaw);
    for(let i=0;i<moves.length;i++){
     currentMove=i;const m=moves[i];keyText=m?.join('/')??'@rest';
     if(m){
       const bare=catalog.get(m[0]);const ev=engine.listEvents(reference,bare.location).find(e=>e.id===m[0]),choice=ev?.choices.find(c=>c.id===m[1]); assert(ev&&choice,'witness content changed '+keyText);
       lastTitle=ev.title;
       await touch(page.locator('#places button[data-location="'+ev.location+'"]'));
       const head=page.locator('#sheetTitle');assert.equal(await head.innerText(),ev.title,'correct scene presented');
       const target=page.locator('button[data-event="'+ev.id+'"][data-choice="'+choice.id+'"]');
       assert(await target.isEnabled(),'affordable in simulation and in UI');await touch(target);
       assert.equal(await head.innerText(),choice.label,'receipt does not belong to the chosen option');
       const text=(await page.locator('#sheet').innerText()).replace(/\s+/g,'');
       assert(text.includes(choice.outcome.replace(/\s+/g,'')),'specific authored outcome appears');
       covered.add(keyText);visibleReceipts++;reference=engine.choose(reference,...m);
     }else{
       await control(page,'rest');await control(page,'confirm-rest');reference=engine.rest(reference);
     }
     currentRaw=await page.evaluate(k=>localStorage.getItem(k),KEY);
     assert.deepEqual(JSON.parse(currentRaw).moves,moves.slice(0,i+1),'one physical input must commit exactly one expected move');
     assert.deepEqual(engine.deserialize(currentRaw),reference,'displayed time-specific receipts rehydrate identically');
     await control(page,'continue');replaysChecked++;
     // Resume once on a non-final route with actions already made; never
     // inject the save. Opening the map must retain the just-played moves.
     if(i===3 && i<moves.length-1 && r%4===0){
       await page.reload();await control(page,'start');
       assert.equal(await page.evaluate(k=>localStorage.getItem(k),KEY),currentRaw);resumed++;
     }
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
   if(r%8===7||r===histories.length-1)console.log(view,(r+1)+'/'+histories.length,'witness journeys;',covered.size+'/'+authored.length,'distinct authored choices tapped');
 }
 assert.deepEqual([...covered].sort(),[...authored].sort());
 assert.equal(urls.size,1,'only the local origin is necessary');
 console.log(JSON.stringify({view,journeys:histories.length,authoredChoices:covered.size,visibleReceipts,stepSnapshots:replaysChecked,resumed,errors},null,2));
}
run().catch(err=>{console.error('Failed at witness',currentRoute+1,'move',currentMove+1,lastTitle,keyText,err);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(site)await site.close();});

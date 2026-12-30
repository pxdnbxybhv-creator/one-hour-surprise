// Read-only sharing from a real sender to an independent reader. All 12 sender
// actions and the reader's own game are made by tapping the published controls.
// Uses test-owned clipboard stubs; never reads or replaces a real user clipboard.
const assert=require('node:assert/strict');
const {startSite,launch}=require('./engine.browser-tools.cjs');
const saveKey='afterglow-town.itinerary.v1';
let site,browser;
const shown=(p,id)=>p.locator('button[data-action="'+id+'"]:visible').first();
const tap=async(p,id)=>{const modal=p.locator('dialog[open] button[data-action="'+id+'"]:visible').first();return (await modal.count()?modal:shown(p,id)).tap();};
const raw=p=>p.evaluate(key=>localStorage.getItem(key),saveKey);
const contexts=[],errors=[],requests=[];
async function context(){
 const c=await browser.newContext({viewport:{width:834,height:1194},deviceScaleFactor:2,isMobile:true,hasTouch:true,
  locale:'zh-CN',colorScheme:'light',reducedMotion:'reduce'});
 contexts.push(c);
 await c.addInitScript(key=>{
   window.testSaveWrites=0;window.testClips=[];window.testRefuseClip=false;
   const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
     if(k===key)window.testSaveWrites++;return orig.call(this,k,v);
   };
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{
     window.testClips.push(text);if(window.testRefuseClip)throw new Error('local test disabled this copy');
   }}});
 },saveKey);
 const p=await c.newPage();p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().startsWith('http'))requests.push(r.url());});
 return p;
}
async function visit(p,where,slot=0){
 await p.locator('#places [data-location="'+where+'"]').tap();
 await p.locator('#sheet [data-choice]:not([disabled])').nth(slot).tap();await tap(p,'continue');
}
async function go(){
 site=await startSite();browser=await launch();
 const sender=await context(),reader=await context();
 await sender.goto(site.url.href+'?source=do-not-share');await tap(sender,'start');
 for(const loc of ['home','clinic','garden','bridge','market','home','clinic','garden','clinic','home','bridge','garden'])await visit(sender,loc);
 const expectedEnd=await sender.locator('#sheetTitle').innerText(),sentSave=await raw(sender);
 assert.equal(JSON.parse(sentSave).moves.length,12);
 await tap(sender,'share');await sender.waitForFunction(()=>!!document.querySelector('#letterURL')?.value);
 const url=await sender.locator('#letterURL').inputValue();assert.equal(new URL(url).search,'');assert(url.startsWith(site.url.href+'#letter='));
 assert.deepEqual(await sender.evaluate(()=>window.testClips),[],'opening sharing does not touch clipboard');
 await tap(sender,'copy-letter');assert.deepEqual(await sender.evaluate(()=>window.testClips),[url]);
 // Permission denied on a later explicit tap: keep a visible selectable link.
 await sender.evaluate(()=>window.testRefuseClip=true);await tap(sender,'copy-letter');
 assert.match(await sender.locator('#copyStatus').innerText(),/长按|手动|选中/);assert.equal(await sender.locator('#letterURL').inputValue(),url);
 assert.equal(await raw(sender),sentSave);
 // Give the recipient a clearly different itinerary, then follow the incoming
 // letter. Sharing should not overwrite, update, or reset their own save.
 await reader.goto(site.url.href);await tap(reader,'start');await visit(reader,'library',1);
 const own=await raw(reader);assert.equal(JSON.parse(own).moves.length,1);
 await reader.goto(url);
 await shown(reader,'unseal').waitFor();const writes=await reader.evaluate(()=>window.testSaveWrites);
 assert.match(await reader.locator('#cover').innerText(),/只读|对方/);await tap(reader,'unseal');
 assert.equal(await reader.locator('#sheetTitle').innerText(),expectedEnd);assert.equal(await raw(reader),own);
 assert.equal(await reader.locator('#sheet [data-action=replay]').count(),0);
 await tap(reader,'journal');assert.equal(await reader.locator('#sheet .ledger-entry').count(),12);
 await tap(reader,'ending');await tap(reader,'postcard');await reader.locator('#postcardResult img').waitFor();
 await tap(reader,'ending');await tap(reader,'leave-letter');
 assert(!new URL(reader.url()).hash);assert.equal(await raw(reader),own);
 assert.equal(await reader.evaluate(()=>window.testSaveWrites),writes,'reading and returning never write the itinerary');
 // Go back via own cover: previous one-action history remains playable.
 await tap(reader,'start');await tap(reader,'journal');assert.equal(await reader.locator('#sheet .ledger-entry').count(),1);await tap(reader,'close');
 // The same protection applies to an incomplete fragment.
 await reader.goto(site.url.href+'#letter=1.bad');await shown(reader,'leave-letter').waitFor();
 assert.match(await reader.locator('#cover').innerText(),/不完整|没能拆开/);
 await tap(reader,'leave-letter');assert.equal(await raw(reader),own);
 assert.deepEqual(errors,[]);assert(requests.every(r=>new URL(r).origin===site.url.origin),'no third party is contacted');
 console.log(JSON.stringify({senderActions:12,recipientOwnActionsBeforeAfter:1,
   readOnlyTitle:expectedEnd,readOnlyLedgerEntries:12,readOnlyPostcardPreview:true,hashLength:new URL(url).hash.length,
   clipboard:'no write before tap; copy success and manual fallback',invalidFragment:'own save retains original value',pageErrors:errors},null,2));
}
go().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{for(const c of contexts)try{await c.close();}catch{}if(browser)await browser.close();if(site)await site.close();});

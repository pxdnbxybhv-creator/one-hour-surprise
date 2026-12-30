// Run: node tests/engine.storage-browser.cjs [local URL]. It starts a local
// Pages-style test server when no URL is supplied; CHROMIUM_PATH is optional.
// Test saving after a temporary outage and two-window update conflicts.
// Node + Playwright are developer QA dependencies, never part of the game.
const assert=require('node:assert/strict'),{startSite,launch}=require('./engine.browser-tools.cjs');
const input=process.argv.slice(2).find(s=>!s.startsWith('--'));let u,site;
const KEY='afterglow-town.itinerary.v1', results=[];
const pending=[];
const clicks=(page,id)=>page.locator('[data-action="'+id+'"]:visible').first().click();
const saved=async page=>page.evaluate(key=>window.localStorage.getItem(key),KEY);
async function action(page,loc,idx=0){
  await page.locator('#places [data-location="'+loc+'"]').click();
  await page.locator('button[data-choice]:not([disabled])').nth(idx).click();
  await clicks(page,'continue');
}
async function newContext(browser,script,arg){
  const ctx=await browser.newContext({viewport:{width:1194,height:834},locale:'zh-CN',isMobile:true,hasTouch:true,
    reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
  pending.push(ctx);
  if(script)await ctx.addInitScript(script,arg);
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4500);await page.goto(u.href);await page.waitForFunction(()=>!document.querySelector('#startBtn')?.disabled);
  return {ctx,page,errors};
}
async function main(){
 site=await startSite(input);u=site.url;
 let browser;
 try {
  browser=await launch();
  // Quota errors can happen after an earlier successful save. Do not claim
  // that the newer step was saved, but do not discard the in-memory choice.
  {
    const {ctx,page,errors}=await newContext(browser,key=>{
       const original=Storage.prototype.setItem;window.qaPauseWrites=false;
       Storage.prototype.setItem=function(k,v){if(k===key&&window.qaPauseWrites)throw new DOMException('No space for local QA','QuotaExceededError');return original.call(this,k,v);};
    },KEY);
    await clicks(page,'start');const original=await saved(page);
    await page.evaluate(()=>window.qaPauseWrites=true);await action(page,'library');
    assert.equal(await saved(page),original);assert.match(await page.locator('#saveStatus').innerText(),/无法保存|不能保存|仅在/);
    await page.evaluate(()=>window.qaPauseWrites=false);await action(page,'market');
    assert.equal(JSON.parse(await saved(page)).moves.length,2);
    const expected=await saved(page);await page.reload();await clicks(page,'start');
    assert.equal(await saved(page),expected);assert.deepEqual(errors,[]);
    results.push('one failed write: the next successful action saves both steps; reload resumes them');await ctx.close();
  }
  {
    const {ctx,page,errors}=await newContext(browser);
    await clicks(page,'start');await action(page,'home');
    const other=await ctx.newPage();other.setDefaultTimeout(4500);other.on('pageerror',e=>errors.push(e.message));
    await other.goto(u.href);await clicks(other,'start');
    await action(page,'market');
    const before=JSON.parse(await saved(page));assert.equal(before.moves.length,2);
    // Either the new choice is appended, or a conflict guard blocks it.
    await other.locator('#places [data-location=library]').click();
    const pick=other.locator('button[data-choice]:not([disabled])').first();
    if(await pick.count()&&await pick.isVisible())await pick.click();
    const after=JSON.parse(await saved(page));
    assert.deepEqual(after.moves.slice(0,2),before.moves);
    assert.deepEqual(errors,[]);results.push('second tab does not erase a newer committed step');await ctx.close();
  }
  console.log(results.map(r=>'PASS '+r).join('\n'));
 }finally{for(const ctx of pending)try{await ctx.close();}catch{}if(browser)await browser.close();if(site)await site.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

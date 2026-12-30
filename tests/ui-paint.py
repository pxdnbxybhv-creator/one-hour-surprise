#!/usr/bin/env python3
"""Profile actual touch clicks and idle world paint under a modal.
Not a physical device benchmark. Uses Chromium with real DOM pointer actions,
2x backing resolution and, optionally, a CPU throttle (--throttle 3).
"""
import argparse, importlib.util, json, pathlib, statistics, time
src=pathlib.Path(__file__).with_name('ui-reading.py')
spec=importlib.util.spec_from_file_location('ui_reading',src)
ref=importlib.util.module_from_spec(spec);spec.loader.exec_module(ref)
from playwright.sync_api import sync_playwright

INIT="""(()=>{
 let air=0,land=0;
 const c=CanvasRenderingContext2D.prototype, clear=c.clearRect, fill=c.fillRect;
 c.clearRect=function(...args){if(this.canvas.classList.contains('world-air'))air++;return clear.apply(this,args)};
 c.fillRect=function(...args){if(this.canvas.classList.contains('world-land')&&args[0]===0&&args[1]===0)land++;return fill.apply(this,args)};
 const res=[];
 addEventListener('click',e=>{
  if(!e.isTrusted)return;
  const b=e.target.closest('button');if(!b)return;
  const kind=b.dataset.action||b.dataset.place||b.dataset.location||b.dataset.choice||b.getAttribute('aria-label')||b.textContent.trim().slice(0,25);
  const at=performance.now();
  requestAnimationFrame(()=>{const first=performance.now();requestAnimationFrame(()=>res.push({kind,first:first-at,second:performance.now()-at}));});
 },true);
 window.__paint=()=>({air,land,res:res.slice()});
})()"""
def delta(p,ms):
    before=p.evaluate('__paint()');p.wait_for_timeout(ms);after=p.evaluate('__paint()');
    return [after['air']-before['air'],after['land']-before['land']]
def action(p,action):
    r=p.locator("dialog[open]")
    (r if r.count() else p).locator('[data-action="'+action+'"]').filter(visible=True).first.tap()
def measure(browser,url,mode,throttle):
    ctx=browser.new_context(viewport={'width':1194,'height':834},device_scale_factor=2,has_touch=True,is_mobile=True,reduced_motion=mode,service_workers='block')
    ctx.add_init_script(INIT);p=ctx.new_page();p.set_default_timeout(15000)
    cdp=ctx.new_cdp_session(p)
    if throttle>1:cdp.send('Emulation.setCPUThrottlingRate',{'rate':throttle})
    p.goto(url,wait_until='load');action(p,"start")
    p.locator(".world-map-pin").first.wait_for();p.wait_for_timeout(220)
    resting_map=delta(p,1650)
    p.locator(".world-map-pin[data-place='home']").tap()
    assert p.locator('.sheet[open] [data-choice]').count()==2
    covered=delta(p,1650)
    action(p,'close');uncovered=delta(p,1650)
    # Touch each of the four "natural" first-day clauses in map-pin and list views.
    for i,id in enumerate(['library','home','garden','market']):
        if i%2==0:p.locator('.world-map-pin[data-place="'+id+'"]').tap()
        else:p.locator('#places [data-location="'+id+'"]').tap()
        p.locator('dialog[open] [data-choice]:not(:disabled)').first.tap();action(p,"continue")
    # Rapid exploration must not spend additional stops.
    for id in ['clinic','market','bridge','library','garden','home']:
        p.locator('#places [data-location="'+id+'"]').tap();action(p,"close")
    assert len(ref.saved(p))==4
    p.wait_for_timeout(150);samples=p.evaluate('__paint().res')
    quant=lambda a,f:sorted(a)[min(len(a)-1,int((len(a)-1)*f))]
    latency={}
    for k in ('first','second'):
        v=[x[k] for x in samples]
        latency[k]={'count':len(v),'p50ms':round(quant(v,.5),1),'p95ms':round(quant(v,.95),1),'maxms':round(max(v),1)}
    result={'reducedMotion':mode,'cpuThrottle':throttle,'staticAndAirCounts':{'map[air,land]':resting_map,'dialog[air,land]':covered,'back[air,land]':uncovered},'clickToAnimationFrame':latency,'slowest':sorted(samples,key=lambda r:-r['second'])[:4]}
    assert covered==[0,0],f'Decorative layers should not repeatedly paint while a sheet is open: {covered}'
    assert resting_map[1]==0 and uncovered[1]==0
    if mode=='reduce':assert resting_map[0]==uncovered[0]==0
    else: assert resting_map[0]>0 and uncovered[0]>0
    ctx.close();return result

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--browser',default=None);ap.add_argument('--out',default='/tmp/afterglow-ui-reading/paint.json');ap.add_argument('--throttle',type=int,default=1)
    a=ap.parse_args();srv,url=ref.host()
    try:
        with sync_playwright() as s:
            b=s.chromium.launch(executable_path=a.browser,args=['--no-sandbox','--disable-dev-shm-usage'])
            result=[measure(b,url,mode,a.throttle) for mode in ('no-preference','reduce')]
            b.close()
        out=pathlib.Path(a.out);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result,indent=2))
    finally:srv.shutdown()
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Independent local Pages browser probe, Python/playwright + caller-supplied Chromium.

No CDN or app APIs are needed. Full flows use only user-visible controls. Local storage is
read back for comparison (never injected to skip actions). Screenshots/stats are excluded
from source by default; pass --out to keep them outside the repo.
"""
from __future__ import annotations
import argparse
import contextlib
import http.server
import json
import os
from pathlib import Path
import threading
import traceback
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT=Path(os.getenv('AFTERGLOW_QA_ROOT',str(Path(__file__).resolve().parents[1]))).resolve()
PREFIX='/afterglow-town/'
VIEWS={
 'desktop': dict(viewport={'width':1440,'height':900},device_scale_factor=1,has_touch=False,is_mobile=False),
 'ipad':dict(viewport={'width':1194,'height':834},device_scale_factor=2,has_touch=True,is_mobile=True),
 'phone':dict(viewport={'width':390,'height':844},device_scale_factor=3,has_touch=True,is_mobile=True),
 'phone-landscape':dict(viewport={'width':844,'height':390},device_scale_factor=2,has_touch=True,is_mobile=True),
 'ipad-portrait':dict(viewport={'width':834,'height':1194},device_scale_factor=2,has_touch=True,is_mobile=True),
 'narrow':dict(viewport={'width':320,'height':568},device_scale_factor=2,has_touch=True,is_mobile=True),
}
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw): super().__init__(*args,directory=str(ROOT),**kw)
    def do_GET(self):
        path=urlsplit(self.path).path
        if not path.startswith(PREFIX):
            self.send_error(404);return
        self.path=self.path[len(PREFIX)-1:]
        return super().do_GET()
    def log_message(self,*args): pass

@contextlib.contextmanager
def local_site():
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try: yield f'http://127.0.0.1:{server.server_port}{PREFIX}'
        finally: server.shutdown()

def fsjson(path,obj):
    path.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')

BOOT_OBSERVE="""
window.__qa={lcp:null,shift:0,long:[],resourceErrors:[]};
['largest-contentful-paint','layout-shift','longtask'].forEach(type=>{
try { new PerformanceObserver(es=>es.getEntries().forEach(e=>{
 if(type==='largest-contentful-paint') __qa.lcp=e.startTime;
 else if(type==='layout-shift'&&!e.hadRecentInput) __qa.shift+=e.value;
 else if(type==='longtask') __qa.long.push(e.duration);
})).observe({type,buffered:true}); } catch(_) {}
});
window.addEventListener('error',e=>{
 if(e.target && e.target!==window && (e.target.src||e.target.href))
 __qa.resourceErrors.push(e.target.src||e.target.href);
},true);
"""
JS_SCAN=r"""
() => {
 const vis=el=>{
   if(!(el instanceof Element)) return false;
   const s=getComputedStyle(el); if(s.visibility==='hidden'||s.display==='none'|| el.closest('[hidden]')) return false;
   if(el.closest('dialog:not([open])')||el.closest('[aria-hidden=true]'))return false;
   const r=el.getBoundingClientRect();return r.width>0&&r.height>0;
 };
 const root=document.querySelector('dialog[open]')||document;
 const label=el=>(el.getAttribute('aria-label')||el.innerText||el.getAttribute('title')||'').replace(/\s+/g,' ').trim().slice(0,90);
 const nodes=Array.from(root.querySelectorAll('button,a[href],[role=button],input,select,summary,[tabindex="0"]')).filter(vis);
 const w=innerWidth,h=innerHeight;
 return {
  view:[w,h],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
  hScroll:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
  title:document.title, lang:document.documentElement.lang,
  focus:[document.activeElement.tagName,label(document.activeElement)],
  dialog:!!document.querySelector('dialog[open]'), htmlDialogs:document.querySelectorAll('[role="dialog"]').length,
  buttons:nodes.map(e=>{
    const r=e.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2;
    const hit=x>=0&&y>=0&&x<w&&y<h?document.elementFromPoint(x,y):null;
    return {name:label(e),action:e.dataset.action||null,choice:e.dataset.choice||null,event:e.dataset.event||null,
     location:e.dataset.location||null,disabled:e.disabled||e.getAttribute('aria-disabled')==='true',
     x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),
     centerIn:x>=0&&x<w&&y>=0&&y<h,hit:!!hit&&(hit===e||e.contains(hit)),hitTag:hit&&hit.tagName,
     pointTarget: getComputedStyle(e).pointerEvents!=='none'};
  }),
  text:(root.innerText||root.body?.innerText||'').slice(-2300),
  images:[...document.images].filter(vis).map(e=>({src:e.currentSrc?.split('/').slice(-1)[0],ok:e.complete&&e.naturalWidth>0,alt:e.alt})),
  qa:window.__qa,
 };
}
"""
def snap(page,report,tag,out,images=True):
    page.wait_for_timeout(120)
    st=page.evaluate(JS_SCAN)
    st['stage']=tag;report['states'].append(st)
    if out and images:
        page.screenshot(path=str(out/(tag+'.png')),scale='css',animations='disabled',timeout=20000)
    return st
def stored(page):
    return page.evaluate("()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))")
def click(loc,mobile):
    # A real coordinate-based user input. Hit-test before dispatching to catch obscured
    # controls; do not synthesize JS "click" events or force-click past the overlay.
    geometry="""el=>{
        el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
        const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;
        const top=document.elementFromPoint(x,y);
        return {x,y,label:(el.getAttribute('aria-label')||el.innerText||'').slice(0,80),
          ok:r.width>0&&r.height>0&&el.isConnected&&!!top&&(top===el||el.contains(top))&&!el.disabled,
          covering:top&&(top.getAttribute('aria-label')||top.tagName)};
    }"""
    # The lazy map import may replace the initial list with its settled layout. Wait for
    # the actual target to be hittable; unlike force-click this never punches through.
    for attempt in range(12):
        hit=loc.evaluate(geometry)
        if hit['ok']:break
        loc.page.wait_for_timeout(125)
    assert hit['ok'], 'control occluded, disabled or outside viewport: '+repr(hit)
    if mobile:loc.page.touchscreen.tap(hit['x'],hit['y'])
    else:loc.page.mouse.click(hit['x'],hit['y'])
def first_visible(loc):
    for i in range(loc.count()):
        e=loc.nth(i)
        if e.is_visible() and e.is_enabled(): return e
    return None
def by_action(page,*actions):
    for action in actions:
        e=first_visible(page.locator('[data-action="'+action+'"]'))
        if e is not None:return e
    return None

def interactions(page,report,out,mobile,mode,view):
    press=lambda e:click(e,mobile)
    def action(name,scope=None):
        container=scope or page
        e=container.locator('[data-action="'+name+'"]:visible:not(:disabled)').first
        e.wait_for(state='visible',timeout=8000)
        press(e)
    dialog=page.locator('dialog[open]')
    def close_panel():
        if mobile:action('close',dialog)
        else:page.keyboard.press('Escape')
        assert dialog.count()==0,'close must dismiss the modal'
    def moves():
        assert page.evaluate("()=>Object.keys(localStorage).some(k=>k.includes('itinerary'))"),'expected itinerary save'
        return page.evaluate("""()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.includes('itinerary')))).moves""")
    def open_place(loc=None,secondary=False):
        host=page.locator('#places')
        if loc is None:
            loc=first_visible(host.locator('[data-empty="false"]')).get_attribute('data-location')
        target=host.locator('[data-location="'+loc+'"]')
        press(target)
        assert dialog.count()==1,'place opens a modal'
        return loc
    def select_when_visible(index):
        ok=dialog.locator('button[data-choice]:not([disabled])')
        assert ok.count()>0,'the player needs an affordable/event choice'
        chosen=ok.nth(index%ok.count())
        text=chosen.locator('b').inner_text() if chosen.locator('b').count() else chosen.inner_text()
        eid=chosen.get_attribute('data-event');cid=chosen.get_attribute('data-choice')
        press(chosen)
        assert dialog.count()==1,'after a decision: receipt'
        assert dialog.get_by_role('heading',name=text,exact=True).count()==1,'receipt must name the selected action'
        return [eid,cid,text]
    # Help is reachable before committing to a game; it must not create a save.
    top=stored(page)
    action('help');assert dialog.count()==1;assert '三天' in dialog.inner_text();close_panel()
    assert stored(page)==top
    action('start');snap(page,report,'01-town',out)
    assert moves()==[],'new game starts with no decision already spent'
    assert page.locator('#places [data-location]').count()==6
    action('journal');assert page.locator('dialog[open] .ledger-entry').count()==0;close_panel()
    action('rest');assert dialog.count()==1
    close_panel();assert len(moves())==0,'examining or cancelling rest costs nothing'
    # Inspect all initial characters without spending time. Returning from an explicitly cancelled
    # visit should not move the map or change the date. One sample gets a visual review.
    for loc in ('home','clinic','library','market','garden','bridge'):
        open_place(loc)
        if loc=='clinic':snap(page,report,'02-first-conversation',out)
        controls=dialog.locator('button[data-choice]')
        assert controls.count()>=2,'each location presents alternatives'
        assert '停步' in dialog.inner_text(),'time cost must be visible before deciding'
        page.wait_for_function("()=>{const i=document.querySelector('dialog[open] img.portrait');return i&&i.complete&&i.naturalWidth>0}",timeout=3000)
        close_panel();assert moves()==[]
    # Independent common-sense scene route, not a model of how humans will play.
    # No score maximization and no internal game imports to pick branches.
    plan={'desktop':['clinic','bridge','garden','library','home','clinic','market','garden','market','bridge','clinic','garden'],
          'ipad':['home','market','library','rest','library','garden','home','rest','bridge','home','market','library'],
          'phone':['library','garden','rest','home','market','clinic','bridge','rest','clinic','bridge','rest','home']}
    locs=plan.get(view,plan['phone']);decisions=[]
    n=12 if mode=='full' else 2
    for i in range(n):
        loc=locs[i]
        before=moves()
        if loc=='rest':
            action('rest');action('confirm-rest',dialog);decision=['rest']
        else:
            open_place(loc)
            decision=select_when_visible(i if view!='desktop' else i//4)
        assert len(moves())==i+1,'one choice must spend precisely one step'
        assert moves()[:i]==before,'existing decisions remain untouched'
        decisions.append(decision)
        if i in (0,3,7,11):snap(page,report,'receipt-%02d'%(i+1),out,images=i in (0,3))
        if i==2:
            # Real tab reload while a receipt is showing, not a state injection.
            save=stored(page);moves_after=moves();page.reload(wait_until='load')
            assert stored(page)==save,'reload must leave the itinerary intact'
            action('start');assert moves()==moves_after
            assert page.locator('#game').is_visible()
            action('journal')
            assert page.locator('dialog[open] .ledger-entry').count()==3
            assert all(word in dialog.inner_text() for word in ['第一日',decisions[0][-1]] if word!='rest')
            close_panel()
        else:
            action('continue',dialog)
        if i<11: assert not dialog.count(),'receipts should return to town'
        if i in (3,7):assert '清晨' in page.locator('#phaseTitle').inner_text(),'after night should be a new morning'
    report['decisions']=decisions
    if mode!='full':return
    assert dialog.count()==1
    assert '最后一页' in dialog.inner_text() or '三日之后' in dialog.inner_text()
    end=page.locator('#sheetTitle').inner_text();report['ending']=end
    snap(page,report,'10-ending',out)
    action('journal',dialog)
    assert dialog.locator('.ledger-entry').count()==12,'journal covers all twelve paid decisions'
    snap(page,report,'11-last-journal',out,images=False)
    action('replay',dialog);assert '重新开始' in dialog.inner_text();snap(page,report,'12-replay-confirm',out,images=False)
    action('cancel-replay',dialog);assert moves() and len(moves())==12
    assert end==page.locator('#sheetTitle').inner_text()
    # A completed game's ending survives a hard reload. Confirming replay resets only after consent.
    page.reload(wait_until='load');action('start');assert end==page.locator('#sheetTitle').inner_text()
    action('replay',dialog);action('confirm-replay',dialog);assert moves()==[]
    assert page.locator('#game').is_visible() and not dialog.count()
    snap(page,report,'13-restarted',out,images=False)

def run_view(browser,url,view,out,mode):
    cfg=VIEWS[view]
    ctx=browser.new_context(**cfg,locale='zh-CN',timezone_id='Asia/Shanghai',color_scheme='light',reduced_motion='reduce')
    if out: out.mkdir(parents=True,exist_ok=True)
    report={'view':view,'url':url,'states':[],'consoleErrors':[],'pageErrors':[],'networkErrors':[],'externalHosts':[],'timing':{}}
    page=ctx.new_page();page.set_default_timeout(8000);page.set_default_navigation_timeout(24000)
    ctx.add_init_script(BOOT_OBSERVE)
    host=urlsplit(url).netloc
    def response(res):
        if res.status>=400:report['networkErrors'].append([res.status,res.url])
    def request(r):
        if r.url.startswith(('http://','https://')) and urlsplit(r.url).netloc!=host:report['externalHosts'].append(urlsplit(r.url).netloc)
    page.on('response',response);page.on('request',request)
    page.on('console',lambda m:report['consoleErrors'].append(m.text) if m.type=='error' else None)
    page.on('pageerror',lambda e:report['pageErrors'].append(str(e)))
    page.on('requestfailed',lambda r:report['networkErrors'].append([r.failure,r.url]))
    try:
        resp=page.goto(url,wait_until='load')
        assert resp and resp.status==200
        page.evaluate('document.fonts.ready');page.wait_for_timeout(300)
        snap(page,report,'00-entry',out)
        if mode!='entry':interactions(page,report,out,cfg['has_touch'],mode,view)
        report['timing']=page.evaluate("""()=>({FCP:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,
            LCP:window.__qa.lcp, CLS:window.__qa.shift, load:performance.getEntriesByType('navigation')[0]?.loadEventEnd,
            totalRequests:performance.getEntriesByType('resource').length,longTasks:window.__qa.long,
            decodedKB:Math.round(performance.getEntriesByType('resource').reduce((a,r)=>a+r.decodedBodySize,0)/1024)
        })""")
        assert not report['pageErrors'],report['pageErrors']
        assert not report['consoleErrors'],report['consoleErrors']
        assert not report['networkErrors'],report['networkErrors']
        assert all(not s['hScroll'] for s in report['states']), 'horizontal overflow'
        assert all(not s['qa']['resourceErrors'] for s in report['states']), 'visual resource error'
        report['passed']=True
    except Exception as exc:
        report['error']=str(exc) or type(exc).__name__;report['trace']=traceback.format_exc(limit=5);report['passed']=False
        try: snap(page,report,'zz-failure',out)
        except Exception: pass
    finally:
        if out:fsjson(out/'report.json',report)
        print(view, 'PASS' if report['passed'] else 'FAIL',report.get('error',''),report['timing'],flush=True)
        ctx.close()
    return report

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'))
    ap.add_argument('--url',default=None)
    ap.add_argument('--views',default='desktop,ipad,phone')
    ap.add_argument('--mode',choices=['entry','smoke','full'],default='full')
    ap.add_argument('--out',type=Path,default=None)
    args=ap.parse_args();views=args.views.split(',')
    assert all(v in VIEWS for v in views)
    with (contextlib.nullcontext(args.url) if args.url else local_site()) as url, sync_playwright() as p:
       exe=args.browser or (str(Path('/tmp/chromium')) if Path('/tmp/chromium').is_file() else p.chromium.executable_path)
       browser=p.chromium.launch(executable_path=exe,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
       reports=[run_view(browser,url,v,args.out/v if args.out else None,args.mode) for v in views]
       browser.close()
    return 0 if all(r['passed'] for r in reports) else 1
if __name__=='__main__':raise SystemExit(main())
